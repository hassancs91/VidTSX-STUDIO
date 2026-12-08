# T130: A command's output is kept without any limit (memory and disk)

Milestone: M6 · Type: fix · Depends on: none · Seriousness: medium

## What is wrong
Found by worker 51 (review T40). `LogTail` (output-report.ts) keeps the unfinished last line with no cap, and re-splits it on every chunk: a command that prints a long stream without a line break grows a string in the main process (9.6 MB kept after 9.6 MB of output, with quadratic copying; a few hundred MB ends in a V8 "Invalid string length" throw inside a stream handler, or a frozen main process). That tail also becomes the job's `message`, saved in the queue database and sent to the screen and the door's `logTail`. The full log file (run-command-job.ts) has no size limit either, so 500 MB of output is 500 MB on disk with no check against the disk floor.

## What a fix must achieve
The kept tail is bounded in lines and in characters per line (for example the last 50 lines, each cut to a few KB, with a mark that it was cut). The log file stops growing at a set size (with a closing note in the log) while the command keeps running and its output is still drained. Memory and main-thread time stay flat whatever the command prints.

## Done when
- [x] A test feeds the run a large output (one endless line, and many lines) and shows the log file stops at its limit while the job still ends normally.
- [x] The expected-failure mark on "the kept tail stays under 1 MB when a command prints 9.6 MB with no line break" (`src/main/services/own-command/log-tail-bound.test.ts`) is removed, and the test passes.
