/**
 * Reads a keyframe list with one frame number per line. Blank lines and lines starting with `#` are ignored.
 * Returns the frame times in milliseconds, sorted and without duplicates, plus the number of lines skipped.
 */
export const parseKeyframes = (
  text: string,
  frameRate: number,
): { times: number[]; skipped: number } => {
  const frames = new Set<number>();
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const frame = Number(line);
    if (!Number.isInteger(frame) || frame < 0) {
      skipped += 1;
      continue;
    }
    frames.add(frame);
  }
  const times = [...frames]
    .sort((a, b) => a - b)
    .map((frame) => Math.round((frame * 1000) / frameRate));
  return { times, skipped };
};

/** Converts keyframe times in seconds, such as ffprobe output, to sorted unique milliseconds. */
export const keyframeTimesFromSeconds = (seconds: number[]): number[] =>
  [...new Set(seconds.map((value) => Math.round(value * 1000)))].sort(
    (a, b) => a - b,
  );
