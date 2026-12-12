import { defineConfig } from '@playwright/test';

// The tests' app windows stay off screen and never take the focus, so the PC can
// be used meanwhile (src/main/utils/quiet-windows.ts). Every launch copies this
// environment. To watch a run, set VIDTSX_QUIET_WINDOWS=0 first.
process.env.VIDTSX_QUIET_WINDOWS ??= '1';

// App smoke test only (e2e/). Run through `pnpm run check:smoke`, which builds
// the app first. Unit tests stay in vitest.
export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
});
