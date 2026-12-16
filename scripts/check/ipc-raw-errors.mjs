// Guard for plain-wording P2: IPC handlers under `src/main/ipc` must not return
// raw `err.message` strings to the screen. Use `failWith(log, err, fallback)`
// from `src/shared/errors/` instead (internal/plain-wording/PLAN.md).
//
// `node scripts/check/ipc-raw-errors.mjs` lists every hit; `--update` lowers the
// baseline to today's counts and refuses to raise it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BASELINE_PATH = path.join(ROOT, 'scripts', 'check', 'ipc-raw-errors-baseline.json');

const IPC_DIR = 'src/main/ipc';
const SKIP = /(\.(test|fixture)\.ts$)|(\.d\.ts$)/;
const ERR_IDENT = /^(err|error|e|ex|cause|caught|failure)$/i;
const LOG_RECEIVERS = /^(log|logger|logEngine|console)$/;
const USER_ERROR_CLASSES = new Set([
  'UserError',
  'ProjectChangedOutsideError',
  'PackageReadError',
  'FeedbackInputError',
  'ModerationBlockedError',
  'LibraryCopyError',
  'LibraryFolderMissingError',
  'TtsTextError',
  'PackPackageError',
  'RenderStalledError',
]);

function isInsideLogCall(node) {
  for (let cur = node.parent; cur; cur = cur.parent) {
    if (ts.isCallExpression(cur) && ts.isPropertyAccessExpression(cur.expression)) {
      const recv = cur.expression.expression;
      if (ts.isIdentifier(recv) && LOG_RECEIVERS.test(recv.text)) return true;
    }
  }
  return false;
}

function isUserErrorCheck(expr, identName) {
  if (!expr) return false;
  if (ts.isParenthesizedExpression(expr)) return isUserErrorCheck(expr.expression, identName);
  if (ts.isBinaryExpression(expr)) {
    if (expr.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword) {
      return (
        ts.isIdentifier(expr.left) &&
        expr.left.text === identName &&
        ts.isIdentifier(expr.right) &&
        USER_ERROR_CLASSES.has(expr.right.text)
      );
    }
    if (expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      return isUserErrorCheck(expr.left, identName) || isUserErrorCheck(expr.right, identName);
    }
    if (expr.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
      return isUserErrorCheck(expr.left, identName) && isUserErrorCheck(expr.right, identName);
    }
  }
  if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === 'isUserError') {
    const arg = expr.arguments[0];
    return Boolean(arg && ts.isIdentifier(arg) && arg.text === identName);
  }
  return false;
}

function isGuardedByUserError(node, identName) {
  for (let cur = node.parent; cur; cur = cur.parent) {
    if (ts.isIfStatement(cur) && isUserErrorCheck(cur.expression, identName)) {
      // Only guard the `then` branch, not `else`.
      const inThen = node.pos >= cur.thenStatement.pos && node.end <= cur.thenStatement.end;
      if (inThen) return true;
    }
    if (ts.isConditionalExpression(cur) && isUserErrorCheck(cur.condition, identName)) {
      const inTrue = node.pos >= cur.whenTrue.pos && node.end <= cur.whenTrue.end;
      if (inTrue) return true;
    }
  }
  return false;
}

function unwrapIdent(expr) {
  let cur = expr;
  while (cur) {
    if (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur)) {
      cur = cur.expression;
      continue;
    }
    return ts.isIdentifier(cur) ? cur.text : null;
  }
  return null;
}

/** Find raw error `.message` reads in one IPC source file: [{ line, text }]. */
export function rawErrorHits(fileName, source) {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found = [];

  const visit = (node, catchVars) => {
    let nextCatchVars = catchVars;
    if (ts.isCatchClause(node) && node.variableDeclaration && ts.isIdentifier(node.variableDeclaration.name)) {
      nextCatchVars = new Set(catchVars);
      nextCatchVars.add(node.variableDeclaration.name.text);
    }

    const isMessageRead =
      (ts.isPropertyAccessExpression(node) && node.name.text === 'message') ||
      (ts.isElementAccessExpression(node) &&
        ts.isStringLiteralLike(node.argumentExpression) &&
        node.argumentExpression.text === 'message');

    if (isMessageRead) {
      const identName = unwrapIdent(node.expression);
      if (
        identName &&
        (nextCatchVars.has(identName) || ERR_IDENT.test(identName)) &&
        !isInsideLogCall(node) &&
        !isGuardedByUserError(node, identName)
      ) {
        const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
        found.push({ line, text: node.getText(file) });
      }
    }

    ts.forEachChild(node, (child) => visit(child, nextCatchVars));
  };

  visit(file, new Set());
  return found;
}

function ipcFiles() {
  return fs
    .readdirSync(path.join(ROOT, IPC_DIR), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.ts$/.test(e.name))
    .map((e) => path.relative(ROOT, path.join(e.parentPath, e.name)).replaceAll('\\', '/'))
    .filter((f) => !SKIP.test(f))
    .sort();
}

export function scanIpc() {
  const byFile = {};
  for (const file of ipcFiles()) {
    const hits = rawErrorHits(file, fs.readFileSync(path.join(ROOT, file), 'utf8'));
    if (hits.length > 0) byFile[file] = hits;
  }
  return byFile;
}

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
  const byFile = scanIpc();
  const total = Object.values(byFile).reduce((n, hits) => n + hits.length, 0);
  if (process.argv.includes('--update')) {
    const first = !fs.existsSync(BASELINE_PATH);
    const { over } = compareToBaseline(byFile, readBaseline());
    if (over.length > 0 && !first) {
      for (const o of over) console.error(`${o.file}: ${o.now} hits, ${o.allowed} allowed`);
      console.error('The baseline only goes down. Use failWith(log, err, fallback) instead.');
      process.exit(1);
    }
    const counts = Object.fromEntries(Object.entries(byFile).map(([file, hits]) => [file, hits.length]));
    fs.writeFileSync(BASELINE_PATH, `${JSON.stringify(counts, null, 2)}\n`);
  } else {
    for (const [file, hits] of Object.entries(byFile)) {
      for (const h of hits) console.log(`${file}:${h.line}  ${h.text}`);
    }
  }
  console.log(`${total} raw error hits in ${Object.keys(byFile).length} IPC files`);
}
