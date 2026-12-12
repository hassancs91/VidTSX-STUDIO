// Finds banned words and em dashes in text users see (UI_SPEC.md "Wording rules").
// `node scripts/check/ui-wording.mjs` lists every hit; `--update` lowers the
// baseline to today's counts and refuses to raise it. It reads the source, so
// text assembled from variables and the tone of a sentence are not covered.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BASELINE_PATH = path.join(ROOT, 'scripts', 'check', 'ui-wording-baseline.json');

const BANNED = [
  ['em dash', /—/],
  ['tool name', /\b(glitchtip|sentry|ffmpeg|ffprobe|remotion|chromium|pytorch|whisper\.cpp|sd-cli|stable-diffusion\.cpp)\b/i],
  ['internal word', /\b(self-hosted|the door|tsx creator|studio agent|system tab|master lane|fail-closed|release pass|keyterms?|manglings?|prox(y|ies)|rerank\w*|stack traces?|vram|bundling|knobs?)\b/i],
  ['file name', /\b(PRESET\.md|preset\.json|project\.json|brand\.json|original\.tsx)\b/],
  ['our own brand as an example', /learn ?with ?hass?an/i],
];

// Names that hold text for the screen, as a JSX attribute or an object key.
const TEXT_NAMES = new Set([
  'title', 'label', 'placeholder', 'aria-label', 'alt', 'description', 'detail', 'hint',
  'emptyText', 'tooltip', 'message', 'error', 'body', 'note', 'caption', 'summary',
]);
// In the main process a `description` is mostly written for an AI model.
const MAIN_TEXT_NAMES = new Set(['title', 'label', 'message', 'error', 'body', 'detail', 'hint']);
const TEXT_CALLS = /^(showToast|set\w*(Error|Failure|Problem|Notice|Message))$/;

const SCREEN_DIRS = ['src/renderer', 'src/features', 'src/shared'];
const MAIN_DIRS = ['src/main'];
// Dev-only screens, and tools whose text goes to an AI model.
const SKIP = /(\.(test|fixture)\.tsx?$)|(\.d\.ts$)|^src\/features\/tools\/|^src\/renderer\/spike0|\/agent-tools\/|^src\/main\/services\/agents\/tools\/|DecisionsTester/;

function isText(value) {
  return /[A-Za-z0-9]/.test(value);
}

function nameOf(node) {
  if (!node) return null;
  if (ts.isStringLiteralLike(node) || ts.isIdentifier(node)) return node.text;
  return ts.isJsxNamespacedName?.(node) ? `${node.namespace.text}:${node.name.text}` : null;
}

/** Every piece of screen text in one source file: [{ line, text }]. */
export function screenTexts(fileName, source, { main = false } = {}) {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const names = main ? MAIN_TEXT_NAMES : TEXT_NAMES;
  const found = [];
  const add = (node, text) => {
    if (isText(text)) found.push({ line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1, text: text.replace(/\s+/g, ' ').trim() });
  };
  // The strings a value can end up as: through ?:, ||, ??, +, templates and parentheses.
  const collect = (node) => {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) add(node, node.text);
    else if (ts.isTemplateExpression(node)) {
      add(node, [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join('…'));
      node.templateSpans.forEach((s) => collect(s.expression));
    } else if (ts.isConditionalExpression(node)) {
      collect(node.whenTrue);
      collect(node.whenFalse);
    } else if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (op === ts.SyntaxKind.PlusToken || op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
        collect(node.left);
        collect(node.right);
      } else if (op === ts.SyntaxKind.AmpersandAmpersandToken) collect(node.right);
    } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) collect(node.expression);
  };
  const visit = (node) => {
    if (ts.isJsxText(node)) add(node, node.text);
    else if (ts.isJsxAttribute(node) && names.has(nameOf(node.name))) {
      collect(node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer);
    } else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) collect(node.expression);
    else if (ts.isPropertyAssignment(node) && names.has(nameOf(node.name))) collect(node.initializer);
    else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && TEXT_CALLS.test(node.expression.text)) collect(node.arguments[0]);
    // A file-level text constant, such as WHAT_IS_THIS.
    else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && /^[A-Z][A-Z0-9_]+$/.test(node.name.text) && !main) collect(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** The banned words in one source file: [{ line, rule, text }]. */
export function wordingHits(fileName, source, options) {
  return screenTexts(fileName, source, options).flatMap(({ line, text }) =>
    BANNED.filter(([, pattern]) => pattern.test(text)).map(([rule]) => ({ line, rule, text })),
  );
}

function sourceFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name))
    .map((e) => path.relative(ROOT, path.join(e.parentPath, e.name)).replaceAll('\\', '/'))
    .filter((f) => !SKIP.test(f))
    .sort();
}

/** Hits of the whole app, by file. */
export function scanApp() {
  const byFile = {};
  for (const [dirs, main] of [[SCREEN_DIRS, false], [MAIN_DIRS, true]]) {
    for (const file of dirs.flatMap(sourceFiles)) {
      const hits = wordingHits(file, fs.readFileSync(path.join(ROOT, file), 'utf8'), { main });
      if (hits.length > 0) byFile[file] = hits;
    }
  }
  return byFile;
}

/** Files with more hits than the baseline allows, and files whose allowance is too high. */
export function compareToBaseline(byFile, baseline) {
  const files = [...new Set([...Object.keys(byFile), ...Object.keys(baseline)])].sort();
  const over = [];
  const stale = [];
  for (const file of files) {
    const now = byFile[file]?.length ?? 0;
    const allowed = baseline[file] ?? 0;
    if (now > allowed) over.push({ file, now, allowed, hits: byFile[file] });
    if (now < allowed) stale.push({ file, now, allowed });
  }
  return { over, stale };
}

export function readBaseline() {
  return fs.existsSync(BASELINE_PATH) ? JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')) : {};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const byFile = scanApp();
  const total = Object.values(byFile).reduce((n, hits) => n + hits.length, 0);
  if (process.argv.includes('--update')) {
    const first = !fs.existsSync(BASELINE_PATH);
    const { over } = compareToBaseline(byFile, readBaseline());
    if (over.length > 0 && !first) {
      for (const o of over) console.error(`${o.file}: ${o.now} hits, ${o.allowed} allowed`);
      console.error('The baseline only goes down. Fix the new wording instead.');
      process.exit(1);
    }
    const counts = Object.fromEntries(Object.entries(byFile).map(([file, hits]) => [file, hits.length]));
    fs.writeFileSync(BASELINE_PATH, `${JSON.stringify(counts, null, 2)}\n`);
  } else {
    for (const [file, hits] of Object.entries(byFile)) for (const h of hits) console.log(`${file}:${h.line}  [${h.rule}]  ${h.text}`);
  }
  console.log(`${total} hits in ${Object.keys(byFile).length} files`);
}
