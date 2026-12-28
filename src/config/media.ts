/** Media player and dummy video options. */

export const DUMMY_RESOLUTION_PRESETS = [
  { label: "640 × 480 (SD 4:3)", width: 640, height: 480 },
  { label: "1280 × 720 (HD)", width: 1280, height: 720 },
  { label: "1920 × 1080 (Full HD)", width: 1920, height: 1080 },
  { label: "3840 × 2160 (4K)", width: 3840, height: 2160 },
];

export const PLAYBACK_RATES = ["0.5", "0.75", "1", "1.25", "1.5", "2"];

/** Video display zoom choices relative to fitting the frame. */
export const VIDEO_ZOOM_OPTIONS = [0.5, 0.75, 1, 1.5, 2] as const;

/** Display aspect ratio overrides. Null shows the source aspect. */
export const VIDEO_ASPECT_OPTIONS: { label: string; value: number | null }[] = [
  { label: "Source", value: null },
  { label: "4:3", value: 4 / 3 },
  { label: "16:9", value: 16 / 9 },
  { label: "1.85:1", value: 1.85 },
  { label: "2.35:1", value: 2.35 },
];
