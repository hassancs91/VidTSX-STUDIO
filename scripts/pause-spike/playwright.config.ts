import { defineConfig } from '@playwright/test';

// The tests' app windows stay off screen and never take the focus, so the PC can
// be used meanwhile (src/main/utils/quiet-windows.ts). Every launch copies this
// environment. To watch a run, set VIDTSX_QUIET_WINDOWS=0 first.
process.env.VIDTSX_QUIET_WINDOWS ??= '1';

// The T13 pause spike only (a measurement, not part of `npm run check`).
export default defineConfig({
  testDir: '.',
  testMatch: 'pause-spike.spec.ts',
  timeout: 7_200_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
});
