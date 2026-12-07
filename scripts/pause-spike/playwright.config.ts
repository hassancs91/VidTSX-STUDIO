import { defineConfig } from '@playwright/test';

// The T13 pause spike only (a measurement, not part of `npm run check`).
export default defineConfig({
  testDir: '.',
  testMatch: 'pause-spike.spec.ts',
  timeout: 7_200_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
});
