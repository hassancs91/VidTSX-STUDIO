// The end of a command's output kept in memory (T36, bounded by T130): the
// last lines, each cut to a set length with a mark, so memory and the time
// spent per chunk stay flat whatever the command prints (one endless line
// included). It becomes the job's message on failure and the door's logTail.

export const TAIL_LINES = 50;
/** The longest line kept; the rest of a longer line is dropped. */
export const MAX_LINE_CHARS = 4096;
export const LINE_CUT_MARK = ' [line cut]';

export class LogTail {
  private lines: string[] = [];
  private partial = '';
  private partialCut = false;
  private endedWithCr = false;

  constructor(private readonly max = TAIL_LINES, private readonly maxLine = MAX_LINE_CHARS) {}

  push(chunk: string): void {
    // A \r\n split across two chunks is one line break.
    const text = this.endedWithCr && chunk.startsWith('\n') ? chunk.slice(1) : chunk;
    if (text === '') return;
    this.endedWithCr = text.endsWith('\r');
    const parts = text.split(/\r\n|\n|\r/);
    this.append(parts[0]);
    for (let i = 1; i < parts.length; i++) {
      this.endLine();
      this.append(parts[i]);
    }
  }

  text(): string {
    const all = this.partial || this.partialCut ? [...this.lines, this.current()] : this.lines;
    return all.slice(-this.max).join('\n');
  }

  private append(part: string): void {
    const room = this.maxLine - this.partial.length;
    if (part.length > room) this.partialCut = true;
    if (room > 0) this.partial += part.slice(0, room);
  }

  private current(): string {
    return this.partialCut ? this.partial + LINE_CUT_MARK : this.partial;
  }

  private endLine(): void {
    this.lines.push(this.current());
    this.partial = '';
    this.partialCut = false;
    // Trimmed in batches so a stream of short lines does not copy the list each time.
    if (this.lines.length > this.max * 2) this.lines = this.lines.slice(-this.max);
  }
}
