# T85: A long prompt makes MOSS-Image about four times slower per step, with no warning

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (correct picture, but a 10,000-character prompt can turn the card's "~5.5 min" into 20+ minutes with nothing on screen saying why)

## What is wrong
Found by review T05 (worker 15, 2026-12-06, real app on the Vagon T4, app plan for a 15 GB card). Same seed, 1024x1024, 12 steps:
- prompt of 48 characters (1344x768, about the same pixel count): 85 s, about 5.5 s per step;
- prompt of 8,000 characters (accepted; the cap from T76 is 10,000): 341 s, about 28 s per step. The picture was correct.
MOSS-Image feeds every prompt token from the Qwen3.5 encoder into the transformer's attention, so cost grows with prompt length. At the default 50 steps an 8,000-character prompt would take roughly 20-25 minutes. Image Studio shows no hint, and the card's time assumes a short prompt.
This can only be shown on a GPU; no unit test is attached.

## What a fix must achieve
A user who writes a long prompt for MOSS-Image learns before Generate that it will be much slower (or the family caps the prompt at a length that keeps the measured time honest). Short prompts are unchanged.

## Done when
- [ ] A test covers the hint (or cap) for a long MOSS prompt and its absence for a short one and for other families
- [ ] Needs the Vagon GPU machine: time a long-prompt MOSS image after the fix and record it in docs/release-1.6/moss-image-measurements.md
