# T122: TSX source sent through the door can still read files outside itself

Milestone: M5 · Type: fix · Depends on: none · Seriousness: high

## What is wrong
Found by review T35 (worker 46, 2026-12-08) on 4a3e1e20. PLAN step 5 says TSX source sent through the door "must be one self-contained file that uses only the packages the app ships". The check (`source-imports.ts`) reads imports with `collectImportSpecifiers` from `shared/studio/shot-lint.ts`, a one-line regex. All of these compile, pass the check, and are then resolved by the render bundle (webpack):
- an import written over several lines (`import {\n a,\n} from '../x.json'`), the normal Prettier layout: the regex stops at the newline and sees no import;
- `import a from'C:/any/file.json'` (no space after `from`);
- a shipped package's subpath that climbs out: `world-atlas/../../../../../../Users/<name>/file.json`. `packageOf` sees `world-atlas`, and webpack's resolver (enhanced-resolve) turns it into any file on the same drive as the app's node_modules (checked by hand: `world-atlas/../../package.json` and a climb to another folder on D: both resolve). Packages with no `exports` map (world-atlas, chroma-js, lottie-web, roughjs, tone, cannon-es, matter-js, opentype.js, topojson-client) all allow it;
- webpack reach-outs that are not import statements: `require.context('C:/Users', true, /\.png$/)`, `new URL('../x.png', import.meta.url)`.
A .json file is inlined as data and an image as an asset, so the source can draw a file's contents into the video, which the caller then downloads (GET /v1/renders/:id/file). PLAN section 5 expects remote callers through a tunnel, so a token holder elsewhere can read the box's JSON files (app settings, other tools' credential files) and pictures.

## What a fix must achieve
Source sent through the door can reach no file other than the shipped packages' own entry points: multi-line and unspaced imports, `export ... from`, `require`, dynamic `import()`, `require.context`, `import.meta` / `new URL(..., import.meta.url)`, and package subpaths containing `..` (or a backslash) are refused with the plain message naming the import. Prefer reading imports from the parsed source (esbuild's metafile or a tokenizer) over the regex, and/or have the bundle refuse any resolved file outside the stored source and node_modules for outside jobs. The shot lint that shares the collector must not get weaker.

## Done when
- [ ] Each escape above is refused before anything is stored, with a message that names the import.
- [ ] A render of an outside source job cannot inline a file outside its own source file and node_modules (a test that tries, fails plainly).
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure marks on the four tests in `src/main/services/door/source-imports-escape.test.ts` ("refuses a relative import written over several lines", "refuses an absolute import with no space after \"from\"", "refuses a shipped package subpath that climbs out of node_modules", "refuses webpack file reach-outs that are not import statements") are removed, and the tests pass.
