/**
 * Where the Agent SDK's own Claude Code binary sits, relative to the folder
 * that holds `node_modules` (the app root in dev, `app.asar.unpacked` in a
 * packaged build). The app only ever runs this copy (claude-provider.ts) and
 * the in-app sign-in launches the same one (claude-sign-in.ts).
 */
export const BUNDLED_CLAUDE_EXE_SEGMENTS = [
  'node_modules',
  '@anthropic-ai',
  'claude-agent-sdk-win32-x64',
  'claude.exe',
] as const;
