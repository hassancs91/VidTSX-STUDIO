import fs from 'fs/promises';
import path from 'path';
import { createHash } from 'crypto';
import { logEngine } from '../../../logging/log-engine';
import { getAppRoot } from '../../utils/paths';
// Imported from the leaf modules, not the barrel: the barrel re-exports
// TimelineComposition and would drag React + remotion into the main bundle.
import { serializeTimeline } from '../../../shared/studio/serialize';
import { timelineDurationInFrames } from '../../../shared/studio/time-math';
import { referencedShotIds } from '../../../shared/studio/shots';
import {
  buildShotEntryParts,
  captionEntryRef,
  kitEntryDirName,
  shotEntryRef,
} from '../../../shared/studio/shot-export';
import { copyKitPinTo, resolveKitPinForExport, rewriteKitImport, shotUsesKit } from './shot-kit-pin';
import type { CaptionSerializeContext } from '../../../shared/studio/serialize';
import type { SourceWord } from '../../../shared/studio/caption-words';
import { masterLane } from '../../../shared/studio/caption-words';
import type { StudioProject, StudioShot } from '../../../shared/types/studio';
import { validateTsxCode } from '../../ipc/tsx-handlers';
import { parseCompositionConfig } from '../composition-config-parser';
import { checkShotSource } from '../source-lint';
import { rewriteFontUrls } from '../font-proxy';
import { collectEntryFontUrls } from '../font-proxy-rewrite';
import { resolveProjectBrand } from './project-brand';
import { buildBrandFontLoaderSource } from '../../../shared/studio/brand-fonts';
import { brandFontStylesheets } from '../brand-fonts';
import { readTranscriptFile } from './asset-transcriber';
import { resolveCaptionTemplate } from './caption-packs';
import { prepareTransitionSources } from './export-transitions';
import { prepareFilterSources } from './export-filters';
import { buildTrackEntryParts, prepareAnalysisTracks, writeAnalysisTracks } from './export-tracks';
import { getProjectCacheDir, getShotVersionPath } from './studio-paths';
import { shotVersionFiles } from './shot-version-files';
import { writeExportContext } from './export-engines/export-context';
import type { ExportSource } from '../../../shared/studio/export-source';
import { proxySourcePaths, resolveAlphaFlags } from './export-alpha';

const log = logEngine.createLogger('StudioExport');

/** Generated entries are disposable; anything older than this is swept. */
const ENTRY_TTL_MS = 24 * 60 * 60 * 1000;

function entryDir(): string {
  return path.join(getAppRoot(), '.vidtsx-temp', 'studio');
}

export interface StudioExportEntry {
  entryPath: string;
  compositionId: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  /** Which file each video asset is read from (docs/studio/EXPORT_OUTPUT_OPTIONS_PLAN.md Phase 2). Absent = originals. */
  source?: ExportSource;
  /**
   * Per asset id, the VIDEO file the entry's URLs point at when it is not the
   * original (a ready proxy under `cache/proxies/`). The passthrough engine
   * copies from the same file; the audio pass reads the originals regardless.
   */
  sourcePaths?: Record<string, string>;
  /**
   * The shot folders (`vK.assets/`) a TSX builder shot's files are served from
   * (shot-version-files.ts, P3 part 6 D8). Registered as asset roots again
   * before the export renders, which may be after a restart. Absent = none.
   */
  assetRoots?: string[];
  /**
   * Every Google Fonts URL the shot, caption and transition COPIES carry (END_TO_END_PLAN §2
   * T7): the export font preflight warms these before the first frame. Absent = none (or an
   * entry from before A4, which skips the preflight).
   */
  fontUrls?: string[];
}

/**
 * Export pre-flight for one shot (D6 Rev 3): re-validate (transpile + import
 * lint + config parse) and return the font-normalized source for the entry
 * copy. Throws a pointed, readable error — the export blocks instead of
 * failing later inside webpack or rendering silently divergent fonts.
 */
async function prepareShotSource(
  project: StudioProject,
  shot: StudioShot,
  assetUrlBase: string,
): Promise<string> {
  const label = `Shot "${shot.name}" (v${shot.activeVersion})`;
  let source: string;
  try {
    source = await fs.readFile(
      await getShotVersionPath(project.id, shot.id, shot.activeVersion),
      'utf-8',
    );
  } catch {
    throw new Error(`${label}: source file is missing on disk — regenerate the shot or remove its clips.`);
  }
  const transpile = await validateTsxCode(source);
  if (!transpile.success) {
    throw new Error(`${label} failed export validation: ${transpile.error ?? 'transpile error'}`);
  }
  const lint = await checkShotSource(source);
  if (!lint.ok) {
    throw new Error(`${label} failed export validation: ${lint.errors.join(' ')}`);
  }
  if (parseCompositionConfig(source) === null) {
    throw new Error(`${label} failed export validation: compositionConfig could not be parsed.`);
  }
  // Same normalization the preview transpiler applies per served file —
  // without it brand fonts hit gstatic.com from headless Chrome at export.
  return rewriteFontUrls(source, assetUrlBase);
}

/**
 * Everything the serializer needs to derive captions at export (D13): the
 * word transcripts of the master lane's assets, read from the project cache,
 * plus the active brand for 'brand'-colored layers. Returns undefined when
 * the project has no enabled caption layer, so the export path is untouched
 * for every project without captions.
 *
 * The words are read HERE rather than stored in the document on purpose: the
 * caption layer follows the edit, so the export derives from the same
 * transcript the editor previewed (fix a typo → both change).
 */
async function loadCaptionContext(
  project: StudioProject,
): Promise<CaptionSerializeContext | undefined> {
  const layer = project.captions;
  if (!layer || !layer.enabled) return undefined;

  const lane = masterLane(project.timeline);
  const assetIds = new Set(
    (lane?.clips ?? [])
      .map((clip) => clip.assetId)
      .filter((id): id is string => id !== undefined),
  );
  const words = new Map<string, SourceWord[]>();
  for (const assetId of assetIds) {
    const transcript = await readTranscriptFile(project.id, assetId);
    if (transcript?.words?.length) {
      words.set(
        assetId,
        transcript.words.map((w) => ({ text: w.text, start: w.start, end: w.end })),
      );
    }
  }

  // A stale brandId resolves to null and the built-in palette takes over —
  // an uninstalled brand must never block an export.
  // Q7f: an imported project that kept its package's tokens project-local
  // resolves through the same helper, so preview and export cannot disagree.
  const brand = await resolveProjectBrand(project.id, project.settings.brandId);

  return { words, brand };
}

/**
 * Export pre-flight for the caption template (D13): the same validate +
 * font-normalize + copy step shots get (D6), so a template renders in the
 * bundle exactly as it did in the preview. Returns null when the layer is
 * absent, disabled, derived nothing, or its pack is not installed — captions
 * degrade to "no captions", they never fail an export.
 */
async function prepareCaptionTemplate(
  project: StudioProject,
  serialized: { tracks: Array<{ kind: string; clips: Array<{ tsx?: { shotId: string } }> }> },
  assetUrlBase: string,
): Promise<{ fileName: string; identifier: string; source: string } | null> {
  const templateId = serialized.tracks.find((t) => t.kind === 'caption')?.clips[0]?.tsx?.shotId;
  if (!templateId) return null;

  const template = await resolveCaptionTemplate(templateId);
  if (!template) {
    log.warn('Caption template not installed — exporting without captions', { templateId });
    return null;
  }
  const label = `Caption template "${template.name}"`;
  const source = await fs.readFile(template.filePath, 'utf-8');
  const transpile = await validateTsxCode(source);
  if (!transpile.success) {
    throw new Error(`${label} failed export validation: ${transpile.error ?? 'transpile error'}`);
  }
  const lint = await checkShotSource(source, { requireCompositionConfig: false });
  if (!lint.ok) {
    throw new Error(`${label} failed export validation: ${lint.errors.join(' ')}`);
  }
  const ref = captionEntryRef(templateId, project.id);
  return {
    fileName: ref.fileName,
    identifier: ref.identifier,
    source: rewriteFontUrls(source, assetUrlBase),
  };
}

/**
 * Build the Remotion entry for an export.
 *
 * The timeline is embedded in the generated file rather than passed as
 * inputProps so the bundle is self-describing: `compositionConfig` gives the
 * existing wrapper the real dimensions and length, and the render queue path
 * needs no Studio-specific branch (the caption pipeline works the same way).
 */
export async function createExportEntry(
  project: StudioProject,
  assetUrlBase: string,
  /** Range exports render exactly this many frames (the window can run past
   *  the last clip — trailing black/silence, like every NLE's in/out export). */
  durationInFramesOverride?: number,
  /**
   * 'proxy' = a draft: every video asset with a ready proxy is read from it
   * (else its original; a transparent asset always from its original, X128).
   */
  videoSource: ExportSource = 'original',
): Promise<StudioExportEntry> {
  const { width, height, fps } = project.settings;
  const durationInFrames =
    durationInFramesOverride ?? timelineDurationInFrames(project.timeline, fps);

  const byId = new Map(project.assets.map((a) => [a.id, a]));
  const captionContext = await loadCaptionContext(project);
  // A full export renders the ORIGINAL media; a draft (Phase 2) reads the
  // 540p preview proxies — per asset, the proxy when it is ready, else the
  // original. The composition keeps the project size either way.
  // X126: a clip whose file carries transparency (a template overlay's WebM)
  // is extracted with alpha, or it paints black over the tracks below. Assets
  // imported before 2.0 have no flag and are probed here, from their original.
  const alphaProject = await resolveAlphaFlags(project, new Set());
  // X128: a proxy is H.264 and never has alpha, so a transparent asset is read
  // from its original even in a draft (proxySourcePaths leaves it out).
  const sourcePaths: Record<string, string> =
    videoSource === 'proxy'
      ? proxySourcePaths(alphaProject, await getProjectCacheDir(project.id))
      : {};
  const serialized = serializeTimeline(
    alphaProject,
    (assetId) => {
      const asset = byId.get(assetId);
      if (!asset) return null;
      return `${assetUrlBase}/asset?path=${encodeURIComponent(sourcePaths[assetId] ?? asset.path)}`;
    },
    captionContext,
  );

  // TSX shots (D6): pre-flight each referenced ready shot, then statically
  // import a normalized COPY from the entry's temp dir — webpack compiles the
  // copies like any TSX (react/remotion resolve via the bundle-worker's
  // node_modules patch), and copying sidesteps path-casing/network-drive
  // quirks. Copying is safe because shots are single-file by lint.
  const shotById = new Map(project.shots.map((s) => [s.id, s]));
  const usedShots = referencedShotIds(serialized)
    .map((id) => shotById.get(id))
    // The serializer only emits tsx clips whose shot is ready; anything else
    // was dropped there, so absence here means an inconsistent document.
    .filter((s): s is StudioShot => s !== undefined && s.status === 'ready');
  const shotRefs = usedShots.map((shot) => shotEntryRef(shot, project.id));

  const dir = entryDir();
  await fs.mkdir(dir, { recursive: true });
  await pruneOldEntries(dir);

  // Prepare everything BEFORE writing: whether any copy imports @vidtsx/kit
  // decides the kit pin, and the pin's version names the folder the copies'
  // rewritten imports point at (Q4 export pinning).
  const preparedShots: string[] = [];
  for (const shot of usedShots) {
    preparedShots.push(await prepareShotSource(project, shot, assetUrlBase));
  }
  // A builder shot's own files (vN.assets/) ride in TIMELINE; one named but missing fails here.
  const versionFiles = await shotVersionFiles(
    serialized,
    await Promise.all(
      usedShots.map(async (shot) => ({ shot, versionPath: await getShotVersionPath(project.id, shot.id, shot.activeVersion) })),
    ),
    assetUrlBase,
  );
  const caption = await prepareCaptionTemplate(project, serialized, assetUrlBase);
  const transitions = await prepareTransitionSources(serialized, project.id, assetUrlBase);
  const filters = await prepareFilterSources(serialized, project.id);
  // Analysis tracks the tracked filters read — refused when incomplete
  // (FILTER_PACKS_DESIGN.md "Analysis tracks": never a half-analysed export).
  const analysisTracks = await prepareAnalysisTracks(project.id, serialized);

  let kitDirName = '';
  const copies = [...preparedShots, ...(caption ? [caption.source] : []), ...transitions.map((t) => t.source)];
  if ((await Promise.all(copies.map(shotUsesKit))).some(Boolean)) {
    const pin = await resolveKitPinForExport(project.id);
    kitDirName = kitEntryDirName(project.id, pin.version);
    await copyKitPinTo(pin, path.join(dir, kitDirName));
    log.debug('Copied pinned kit beside the shot copies', { kitDirName });
  }
  const pinKit = async (source: string) => (kitDirName ? rewriteKitImport(source, kitDirName) : source);

  for (let i = 0; i < usedShots.length; i++) {
    await fs.writeFile(path.join(dir, shotRefs[i].fileName), await pinKit(preparedShots[i]), 'utf-8');
  }

  // The caption template copy rides beside the shot copies (same TTL sweep).
  if (caption) {
    await fs.writeFile(path.join(dir, caption.fileName), await pinKit(caption.source), 'utf-8');
  }
  // So do the pack transitions' (TRANSITION_PACKS_DESIGN.md "Delivery").
  for (const t of transitions) {
    await fs.writeFile(path.join(dir, t.ref.fileName), await pinKit(t.source), 'utf-8');
  }
  // Pack filters are bundled `.js` modules copied VERBATIM — no font rewrite,
  // no kit pin, no transpile (FILTER_PACKS_DESIGN.md "Delivery"): the entry
  // imports exactly the file the pack ships, so export = preview = pack.
  for (const f of filters) {
    await fs.writeFile(path.join(dir, f.ref.fileName), f.source, 'utf-8');
  }
  // The tracks ride the same way: the cache files verbatim (a mask's blobs
  // copied beside its index), so the render reads exactly the frames the
  // Player painted from.
  await writeAnalysisTracks(dir, analysisTracks);

  const { imports, componentsLiteral } = buildShotEntryParts(shotRefs);
  const transitionParts = buildShotEntryParts(transitions.map((t) => t.ref));
  const filterParts = buildShotEntryParts(filters.map((f) => f.ref));
  const trackParts = buildTrackEntryParts(analysisTracks, assetUrlBase, dir);
  const captionImport = caption
    ? `import ${caption.identifier} from './${caption.fileName}';`
    : '';
  const compositionId = `studio-${project.id}`;
  // Brand fonts (gap 10): the entry links the brand's cached Google Fonts and
  // holds the first frame until they are ready — never past the loader's own
  // timeout, and not at all for a brand with no fetchable family. Anything
  // going wrong here leaves the export exactly as it was before.
  let fontLoader = '';
  try {
    const brand = await resolveProjectBrand(project.id, project.settings.brandId);
    if (brand) {
      const fontSet = await brandFontStylesheets(brand.fonts, assetUrlBase);
      fontLoader = buildBrandFontLoaderSource(fontSet.stylesheets, fontSet.families);
    }
  } catch (err) {
    log.warn('Brand fonts unavailable for this export', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  const source = `// Auto-generated VidTSX Studio export entry — safe to delete.
import React from 'react';
${fontLoader ? "import { continueRender, delayRender } from 'remotion';\n" : ''}import { TimelineComposition${trackParts.sharedImports.map((name) => `, ${name}`).join('')} } from '@shared/studio';
${imports ? `${imports}\n` : ''}${captionImport ? `${captionImport}\n` : ''}${transitionParts.imports ? `${transitionParts.imports}\n` : ''}${filterParts.imports ? `${filterParts.imports}\n` : ''}${trackParts.imports ? `${trackParts.imports}\n// analysis tracks: ${trackParts.hashes}\n` : ''}
${fontLoader}export const compositionConfig = {
  id: "${compositionId}",
  width: ${width},
  height: ${height},
  fps: ${fps},
  durationInFrames: ${durationInFrames}
};

const TIMELINE = ${JSON.stringify(versionFiles.timeline)};
${componentsLiteral ? `\nconst SHOT_COMPONENTS = ${componentsLiteral};\n` : ''}${transitionParts.componentsLiteral ? `\nconst TRANSITION_COMPONENTS = ${transitionParts.componentsLiteral};\n` : ''}${filterParts.componentsLiteral ? `\nconst FILTER_DEFINITIONS = ${filterParts.componentsLiteral};\n` : ''}${trackParts.literal ? `\nconst ANALYSIS_TRACKS = ${trackParts.literal};\n` : ''}
// \`layer\` arrives as a render input prop: the shot-composite export engine
// renders the shot layer alone with alpha (docs/export-engines-plan.md
// "Engine 3"); every other render passes nothing and gets the whole timeline.
export default function StudioTimelineExport(props: { layer?: 'shots' }) {
  return <TimelineComposition timeline={TIMELINE}${componentsLiteral ? ' components={SHOT_COMPONENTS}' : ''}${caption ? ` captionComponent={${caption.identifier}}` : ''}${transitionParts.componentsLiteral ? ' transitionComponents={TRANSITION_COMPONENTS}' : ''}${filterParts.componentsLiteral ? ' filterDefinitions={FILTER_DEFINITIONS}' : ''}${trackParts.literal ? ' tracks={ANALYSIS_TRACKS}' : ''} layer={props.layer} />;
}
`;

  const hash = createHash('md5').update(source).digest('hex').slice(0, 8);
  const entryPath = path.join(dir, `studio-entry-${project.id}-${hash}.tsx`);
  await fs.writeFile(entryPath, source, 'utf-8');
  log.debug('Generated export entry', { entryPath, durationInFrames, shots: shotRefs.length, transitions: transitions.length, filters: filters.length, tracks: analysisTracks.faces.length, masks: analysisTracks.masks.length });

  // The font preflight's input: scanned from the copies exactly as written (T7).
  const fontUrls = [...new Set([
    ...preparedShots,
    ...(caption ? [caption.source] : []),
    ...transitions.map((t) => t.source),
  ].flatMap(collectEntryFontUrls))];
  const entry: StudioExportEntry = {
    entryPath, compositionId, width, height, fps, durationInFrames,
    ...(videoSource === 'proxy' ? { source: videoSource, sourcePaths } : {}),
    ...(versionFiles.assetRoots.length > 0 ? { assetRoots: versionFiles.assetRoots } : {}),
    ...(fontUrls.length > 0 ? { fontUrls } : {}),
  };
  // The export engines read the document back when the render starts
  // (docs/export-engines-plan.md) — a sidecar beside the entry, same sweep.
  await writeExportContext({ project, entry });
  return entry;
}

async function pruneOldEntries(dir: string): Promise<void> {
  try {
    const now = Date.now();
    const entries = await fs.readdir(dir, { withFileTypes: true });
    await Promise.all(
      entries
        // Entry files, pinned-kit copy folders, the filters' .js copies AND
        // the mask blobs' .bin copies — everything the entry step writes
        // carries the studio-entry- prefix precisely so this sweep owns it.
        .filter((e) => e.name.startsWith('studio-entry-') && (e.isDirectory() || /\.(tsx|json|js|bin)$/.test(e.name)))
        .map(async (entry) => {
          const full = path.join(dir, entry.name);
          const stat = await fs.stat(full).catch(() => null);
          if (stat && now - stat.mtimeMs > ENTRY_TTL_MS) {
            await fs.rm(full, { force: true, recursive: entry.isDirectory() }).catch(() => {});
          }
        }),
    );
  } catch {
    // Sweeping is best-effort.
  }
}
