# T95: A damaged render-queue database stops the app from opening

Milestone: M2 · Type: fix · Depends on: none · Seriousness: medium (no window and no message; the user cannot reach anything in the app until they find and delete the file by hand)

## What is wrong
Found by review T12 (worker 26, 2026-12-07), in the built app on an isolated profile.
1. With `<userData>/render-queue/render.db` replaced by a non-database file (or a folder), the app starts but the main window never opens. Nothing is shown to the user.
2. `migrateRenderQueue` (`src/main/services/render-queue-migrate.ts`) calls `getDb()` in the startup sequence (`src/main/index.ts`) with no guard, and `getDb()` now also runs the migrations; any throw there ends startup. The same was true of 1.5.3's `getDb`, but the queue is now the core of the app and every later milestone (tray, door) depends on it, and a failed migration (for example a full disk) has the same effect.

## What a fix must achieve
A render-queue database that cannot be opened or migrated never stops the app from opening. The failure is logged with detail, the Queue screen shows its error state ("The render queue could not be read." with Try again), and submits are refused with a plain message. The damaged file is not deleted silently; if the fix sets it aside and starts a fresh one, the user is told.

## Done when
- [x] A test: a migration that throws leaves the app able to open and the failure logged
- [x] The expected-failure mark on "a damaged render-queue database still lets the app open, and the Queue screen says it could not be read" (`e2e/review-t12-queue-screen.spec.ts`) is removed, and the test passes.
