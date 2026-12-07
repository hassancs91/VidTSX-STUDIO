# T102: agent-service.ts grew to 472 lines with the agent render code

Milestone: M2 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T12 (worker 26, 2026-12-07), code read.
`src/main/services/agents/agent-service.ts` was already past the 300-line limit (414 lines at main 0724c417). T10 added the render follow, submit, reconcile and double-click guard there (now 472 lines) instead of giving that job its own file, so the file keeps growing as a catch-all (Modularity rule).

## What a fix must achieve
The agent render job (submit, follow, reconcile on open, the in-flight guard) lives in its own module that the service calls; `agent-service.ts` is no longer than before M2. Behaviour and the existing tests stay as they are.

## Done when
- [x] The expected-failure mark on "is no longer than it was before milestone M2 (414 lines)" (`src/main/services/agents/agent-service-size-review.test.ts`) is removed, and the test passes.
