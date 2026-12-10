# T144: Atomic JSON write gives up too soon on a locked file

Milestone: M6 · Type: fix · Depends on: none · Seriousness: medium-low

## What is wrong
Found by worker 65, filed by the orchestrator. `writeJsonFile` in `src/main/services/agents/agent-sessions.ts` (the write-then-rename helper that saves `session.json` and `chat.json`) gives up after `RENAME_ATTEMPTS = 5` rename tries with a 25 ms × attempt wait (about 250 ms in all). On Windows a rename can fail with EPERM, EBUSY or EACCES for longer while antivirus, the search indexer or another writer of the same file holds it. The unit test `agent-sessions.test.ts` "survives many writes of one session at once" now fails every run on this laptop: worker 65's repro (20 concurrent renames onto one file) needs 6-7 tries. In the app the same failure loses a session or chat save.

## What a fix must achieve
- Retry only the transient lock codes (EPERM, EBUSY, EACCES); any other error fails at once.
- The retry is bounded by time (about 2 s in all) with a growing wait, not a small fixed count.
- On final failure the temp file is removed and a clear error is thrown and logged with detail (no silent data loss, no leftover temp files).

## Done when
- [x] Unit tests: the normal case, a few transient failures then success, and a permanent failure (temp file removed, clear error); a non-transient error is not retried
- [x] `agent-sessions.test.ts` passes repeatedly (run alone at least 5 times)
- [x] `npm run check` fully passes

## Result (worker 66)
- New shared helper `src/main/utils/atomic-json-write.ts` (`writeJsonFileAtomic`): own temp name per write, rename via `renameWithRetry` with a time budget (`ATOMIC_WRITE_BUDGET_MS` = 2000 ms; waits 25, 50, ... capped at 250 ms). On final failure the temp file is removed, the failure is logged (file, code, message) and an `AtomicWriteError` with a plain message is thrown ("Could not save session.json: the file stayed locked by another program (EPERM). The previous version was kept."). A non-lock error (ENOSPC, ENOENT ...) is not retried.
- `src/main/utils/rename-retry.ts`: `renameWithRetry` gained `budgetMs` and `maxDelayMs` (existing callers unchanged: 8 tries by default) and exports `isTransientRenameError`.
- `agent-sessions.ts`: `writeJsonFile` now calls the helper; `RENAME_ATTEMPTS` is gone.
- Not changed: other stores with their own temp+rename (artifact-store, tool-call-log, agent-memory, flow-run-store) — outside this task.
- Tests: `atomic-json-write.test.ts` (normal write, replace, six lock refusals then success, a lock that never clears: temp removed + old file kept + clear error + logged, ENOSPC not retried, retries fill the time budget); `rename-retry.test.ts` (+2 budget cases). `agent-sessions.test.ts` passed 6 runs in a row alone (18/18 each).
- `npm run check` (worker 66): ALL PASS - types 24/8 baseline, unit 880 files / 8164 tests, dependency scan 0 serious 21 allowlisted 0 stale, secret scan 0, smoke 60/60 (20.2 m).
