# T35: Review milestone 5

Milestone: M5 · Type: review · Depends on: T28, T29, T30, T31, T32, T33, T34

## What to review
The door against plan step 5, its gate, section 5 and decisions D6, D8 and D10. Try to break it: no token, a wrong token, an `Origin` header, a 3 MB body, the 101st waiting job, cancelling an in-app job, a download by path, an output path that climbs out of the allowed folders, source that imports a local file, a request from another machine on the network (must not connect), the same request id twice, a thousand status calls in a second. Search the logs for the token. Confirm no call can force a job or run a command.

## Blocks to check
- [ ] (Least privilege) Each key and database user can do only what the app needs. No admin or root key is used while the app runs.
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
- [ ] The door listens on 127.0.0.1 only: a request to the machine's network address does not connect
- [ ] The token appears in no log file and in no renderer state until the user clicks Show
