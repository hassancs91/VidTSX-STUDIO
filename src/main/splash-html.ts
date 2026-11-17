/**
 * The startup splash page as one self-contained HTML string: inline CSS, one
 * inline script for status updates, the app icon as a data URL. Nothing is
 * read from disk by the page itself, so it paints as soon as its process is up.
 * Colours are the UI_SPEC tokens (app-bg-deep, accent-purple, text-*).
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
    background: #131316;
    color: #e0e0e0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    overflow: hidden;
    user-select: none;
    cursor: default;
  }
  .frame {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 0 1px #2a2a2e;
    background:
      radial-gradient(420px 260px at 50% 38%, rgba(127, 119, 221, 0.16), transparent 70%),
      #131316;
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
  .name { margin-top: 14px; font-size: 22px; font-weight: 600; letter-spacing: 0.3px; color: #c8b4ff; }
  .version { margin-top: 4px; font-size: 11px; color: #666666; }
  .footer { position: absolute; left: 24px; right: 24px; bottom: 22px; }
  .track { height: 2px; border-radius: 1px; background: #2a2a2e; overflow: hidden; }
  .bar {
    width: 34%;
    height: 100%;
    border-radius: 1px;
    background: linear-gradient(90deg, rgba(127, 119, 221, 0), #7F77DD 40%, #c8b4ff);
    animation: slide 1.15s cubic-bezier(0.45, 0, 0.55, 1) infinite;
  }
  @keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
  .status { margin-top: 10px; font-size: 11px; color: #999999; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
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
