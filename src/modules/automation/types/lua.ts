/** Media data a macro can read through aegisub.audio_peaks and aegisub.frame_from_ms. */
export type LuaMedia = {
  /** Waveform peaks at the editor's density, or null when no audio is decoded. */
  peaks: Float32Array | null;
  /** Presentation time of each video frame in ms. Empty for constant frame rate or no video. */
  frameTimes: number[];
  /**
   * Mono 8 kHz PCM for aegisub.audio_samples, or null. Only decoded when a macro uses it.
   */
  samples: Int16Array | null;
};

export const EMPTY_LUA_MEDIA: LuaMedia = {
  peaks: null,
  frameTimes: [],
  samples: null,
};

/** A request to run one macro from a source. `macroIndex` null lists the macros instead. */
export type LuaRunRequest = {
  code: string;
  macroIndex: number | null;
  input: string;
  media: LuaMedia;
};

/** The answer to a dialog the macro displayed, replayed on the next run. */
export type DialogAnswer = {
  button: string;
  results: Record<string, unknown>;
};
