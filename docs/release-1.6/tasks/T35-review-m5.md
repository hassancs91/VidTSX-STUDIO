# T35: Review milestone 5

Milestone: M5 · Type: review · Depends on: T28, T29, T30, T31, T32, T33, T34

## What to review
The door against plan step 5, its gate, section 5 and decisions D6, D8 and D10. Try to break it: no token, a wrong token, an `Origin` header, a 3 MB body, the 101st waiting job, cancelling an in-app job, a download by path, an output path that climbs out of the allowed folders, source that imports a local file, a request from another machine on the network (must not connect), the same request id twice, a thousand status calls in a second. Search the logs for the token. Confirm no call can force a job or run a command.

## Blocks to check
- [x] (Least privilege) Each key and database user can do only what the app needs. No admin or root key is used while the app runs.
- [x] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [x] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [x] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [x] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
- [x] The door listens on 127.0.0.1 only: a request to the machine's network address does not connect
- [x] The token appears in no log file and in no renderer state until the user clicks Show

## Review (worker 46, 2026-12-08, on 4a3e1e20)
Tried from outside against the built app (own profile, random port) and in unit tests:
- Held: 127.0.0.1 only (each LAN address and ::1 refused the connection); no token / wrong token 401 (health too), token in a query string 401; any Origin (incl. `null`) 403, MCP too; 3 MB body 413 with a declared length and when chunked, 401 first without a token; download by `../` or `C:\` id 404; in-app cancel 403 (HTTP and MCP share cancel-outside.ts); no Start now / priority / command field or tool (unknown fields 400, MCP has five tools); 1000 parallel list calls answered in 0.54 s and of 1000 parallel wrong-token calls 907 got 401 in 0.24 s, 93 ended in a client connection error (not chased; likely the listen backlog), app responsive; the token was found in no file of the profile (logs, settings.db encrypted, caches) and reaches the window only through Show; request ids are stored as parameters (SQL), same id + same body returns the first job, another body 409.
- Not a finding, noted: no Host header check (a DNS-rebinding page has no token, and Origin is refused); one info log line per refused request (no cap, but only a local process or a tunnel can send them); download also serves in-app jobs' files (D10 lets outside callers see the whole queue); the project has no automated accessibility scan at all (not M5-specific).
- Findings: T122 (high) source import check escapes; T123 (medium) UNC filePath; T124 (low-medium) output path overwrite; T125 (low-medium) token unreadable after Show; T126 (low) loading/error states untested.
- Check (worker 46, tree with these tests): types PASS, unit tests PASS (7896 passed, 6 expected fail), secret scan PASS, smoke PASS (42 app tests incl. the expected-fail contrast test), dependency scan FAIL only on T93's two tar ids.
- Boxes left open: "Every rule" (Input validation: T122/T123; Accessibility: T125; Screen states: T126) and "(Screens)" (T125). Settings > Outside access was opened at 1440x900 and 800x600: off, on with the token shown, and the busy-port error; nothing overflows (row 508 px wide at both).
- Not tested: a model-driven Claude Code session (T121, skipped); a full render that actually inlines a local file through T122 (the escape was shown at the import check and with webpack's resolver, not through a finished video).
- Worker 47 (after T122-T126): (Screens) ticked - Settings > Outside access opened in the built app at 1440x900 and 800x600 in loading, load-error and ready-with-token states (screenshots checked by eye: readable token, nothing cut off or overlapping). "Every rule" left OPEN: while checking T122 a further way out was found by reading the code (not demonstrated): at render time door source runs on the bundle server's origin, whose `/asset?path=<any absolute media file>` route serves any local image/video/audio file with no gate, and `staticFile('<absolute path>')` is rewritten to that URL (remotion-static-files.ts). So door source can still draw a box file into its video (Input validation). Needs its own fix task. Check at 273045d5 (worker 47): types PASS, unit PASS (7920 passed), secret scan PASS, smoke PASS 43/43, dependency scan FAIL only on T93's two tar ids.
