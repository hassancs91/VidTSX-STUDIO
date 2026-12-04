# T28: Turn the door on: port, token and refusals

Milestone: M5 · Type: build · Depends on: T27

## What to build
Settings gets an "Outside access" section. The door is off by default. Turning it on starts a local server that listens on this machine only (default port 47811, changeable) and creates a token. The token can be shown and regenerated. Every call needs it, and the health call answers with the app version. Plan step 5.

## Blocks
API keys, Secure defaults

## Done when
- [ ] With the door off, nothing listens on the port
- [ ] With it on, `GET /v1/health` with the token answers with the app version, on 127.0.0.1 only
- [ ] A missing or wrong token gets 401 on every call, health included
- [ ] A request that carries an `Origin` header is refused
- [ ] A body over 2 MB is refused with 413
- [ ] The token is stored encrypted and never appears in a log line
- [ ] (API keys) Regenerating the token makes the old one stop working at once
- [ ] If the port is taken, the door stays off and Settings says which port is busy; changing the port and turning it on again works
- [ ] A port outside 1024–65535 or not a number is refused with a plain message
- [ ] The renderer only receives the token when the user clicks Show

## How to test
- Code tests: each refusal with its status code, the regenerate path, the busy-port path, the bind address.
- App test: turn the door on, call health with `curl`, regenerate the token and see the old one fail.
- The plan keeps the token readable (stored encrypted, shown on request), so the "shown once, only its hash stored" half of the API keys block is not used here.

## Needs from you
None
