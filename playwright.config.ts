import { defineConfig } from '@playwright/test';

// App smoke test only (e2e/). Run through `pnpm run check:smoke`, which builds
// the app first. Unit tests stay in vitest.
export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
});
