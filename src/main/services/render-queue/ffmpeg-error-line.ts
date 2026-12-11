// The line of an ffmpeg log that says what went wrong. When ffmpeg fails,
// Remotion's error is ffmpeg's whole output: the version banner, the build
// configuration, the stream mapping, warnings, then the failure. Its first
// line is always "ffmpeg version …", which says nothing (found 2026-12-09:
// a failed NVENC render showed only the banner on its Queue row).

const BANNER = /^ffmpeg version\s/;
/** ffmpeg's prefix on a component's line: "[h264_nvenc @ 000002…]" or "[vost#0:0/h264_nvenc @ 0x…]". */
const COMPONENT = /^\[(?:[^\]/]*\/)?([^\]@]+?)\s*@\s*[^\]]*\]\s*/;
const FAILURE = /\b(?:cannot|could not|couldn't|unable|error|failed|invalid|not found|no such|unknown|not supported|unsupported|permission denied)\b/i;
/** Follow-on lines that repeat a failure in general words: never the cause. */
const FOLLOW_ON = /maybe incorrect parameters|Error sending frames to consumers|Task finished with error code|Terminating thread with return code|Nothing was written into output file|^Conversion failed!?$/i;
const PROGRESS = /^frame=\s*\d+/;
/** The banner's build lines and the input/output description ("bt470bg/unknown" is not a failure). */
const INFO = /^(?:built with|configuration:|lib[a-z]+\s+\d|(?:Input|Output|Stream) #|Duration:|Stream mapping:|Metadata:)/;

/** True when `lines` are ffmpeg's own output (it starts with the version banner). */
export function isFfmpegLog(lines: readonly string[]): boolean {
  const first = lines.map((l) => l.trim()).find((l) => l.length > 0);
  return first !== undefined && BANNER.test(first);
}

/**
 * The cause in an ffmpeg log: the first line that reports a failure and is not
 * a general follow-on, with its "[name @ address]" prefix turned into "name: ".
 * Else its last meaningful line ("Conversion failed!"). Null when there is none.
 */
export function ffmpegErrorLine(lines: readonly string[]): string | null {
  const trimmed = lines.map((l) => l.trim()).filter((l) => l.length > 0 && !BANNER.test(l) && !PROGRESS.test(l));
  const cause = trimmed.find((l) => !INFO.test(l) && FAILURE.test(l.replace(COMPONENT, '')) && !FOLLOW_ON.test(l.replace(COMPONENT, '')));
  const line = cause ?? trimmed[trimmed.length - 1];
  if (!line) return null;
  const component = COMPONENT.exec(line);
  return component ? `${component[1].trim()}: ${line.slice(component[0].length)}` : line;
}
