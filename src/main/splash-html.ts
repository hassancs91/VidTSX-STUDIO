/**
 * The startup splash page as one self-contained HTML string: inline CSS, one
 * inline script for status updates, the app icon as a data URL. Nothing is
 * read from disk by the page itself, so it paints as soon as its process is up.
 * The look is Prism (internal/ui-v2/mockups/batch-5…, "Splash window"): the app's
 * own near-black ground, no glow, the spectrum on the bar. The page cannot read
 * the app's CSS, so every colour is a COPY of a token value from
 * src/renderer/styles/global.css, named beside it: change both together. The
 * Prism fonts are not loaded here (no file, no network), so system stacks.
 */
export function buildSplashHtml(opts: { version: string; iconDataUrl: string | null }): string {
  const icon = opts.iconDataUrl
    ? `<img class="icon" src="${opts.iconDataUrl}" alt="" draggable="false">`
    : '<div class="icon icon-fallback"></div>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>VidTSX Studio</title>
<style>
  html, body { margin: 0; height: 100%; }
  body {
    background: #08090c; /* --color-app-deep */
    color: #eceef6; /* --color-text-primary */
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    overflow: hidden;
    user-select: none;
    cursor: default;
  }
  .frame {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 0 1px #262a38; /* --color-border-input */
    background: #08090c; /* --color-app-deep */
  }
  .center {
    position: absolute;
    left: 0; right: 0; top: 56px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .icon { width: 96px; height: 96px; }
  .icon-fallback { border-radius: 22px; background: linear-gradient(135deg, #d6a8f6, #7a8ff0); }
  /* --color-text-primary */
  .name { margin-top: 14px; font-size: 22px; font-weight: 600; letter-spacing: -0.02em; color: #eceef6; }
  /* --color-text-dim, on the system part of --font-mono */
  .version {
    margin-top: 4px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;
    font-size: 11px;
    color: #596074;
  }
  .footer { position: absolute; left: 24px; right: 24px; bottom: 22px; }
  .track { height: 2px; border-radius: 1px; background: #1b1e29; overflow: hidden; } /* --color-border */
  .bar {
    width: 34%;
    height: 100%;
    border-radius: 1px;
    background: linear-gradient(100deg, #7df0ff, #b79cff 55%, #ff7ad9); /* --gradient-spectrum */
    animation: slide 1.15s cubic-bezier(0.45, 0, 0.55, 1) infinite;
  }
  @keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
  /* --color-text-muted */
  .status { margin-top: 10px; font-size: 11px; color: #7e8499; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
</head>
<body>
  <div class="frame">
    <div class="center">
      ${icon}
      <div class="name">VidTSX Studio</div>
      <div class="version">Version ${opts.version}</div>
    </div>
    <div class="footer">
      <div class="track"><div class="bar"></div></div>
      <div class="status" id="status">Starting…</div>
    </div>
  </div>
  <script>
    window.__setStatus = (text) => { document.getElementById('status').textContent = text; };
  </script>
</body>
</html>`;
}
