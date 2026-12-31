import { atom } from "jotai";
import {
  MANTINE_COLOR_NAMES,
  SYNTAX_CATEGORIES,
  type SyntaxCategoryKey,
  type SyntaxColor,
} from "@/modules/ass/config/syntax";
import {
  WRAP_STYLE_VALUES,
  YCBCR_MATRIX_VALUES,
  type WrapStyle,
  type YcbcrMatrix,
} from "@/modules/ass/utils/ass";
import {
  atomWithStorage,
  createJSONStorage,
  unstable_withStorageValidator,
} from "jotai/utils";

const storageOptions = { getOnInit: true };

const preference = <T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T,
) => {
  const storage = unstable_withStorageValidator<T>((value): value is T => {
    if (isValid(value)) return true;
    console.warn(`Invalid stored setting "${key}"; using its default.`);
    return false;
  })(createJSONStorage<unknown>());
  return atomWithStorage(key, initial, storage, storageOptions);
};

const numberPreference = (
  key: string,
  initial: number,
  min: number,
  max: number,
) =>
  preference(
    key,
    initial,
    (value): value is number =>
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max,
  );
const booleanPreference = (key: string, initial: boolean) =>
  preference(
    key,
    initial,
    (value): value is boolean => typeof value === "boolean",
  );

export const autosaveEnabledAtom = booleanPreference("backup.enabled", true);
export const autosaveIntervalAtom = numberPreference(
  "backup.intervalSeconds",
  300,
  10,
  86400,
);
export const historyLimitAtom = numberPreference(
  "advanced.historyLimit",
  50,
  1,
  500,
);
export const subtitleDurationAtom = numberPreference(
  "timing.durationMs",
  2000,
  1,
  3600000,
);
export const followingDurationAtom = numberPreference(
  "timing.followingDurationMs",
  5000,
  1,
  3600000,
);
export const leadInAtom = numberPreference("timing.leadInMs", 0, 0, 3600000);
export const leadOutAtom = numberPreference("timing.leadOutMs", 0, 0, 3600000);
export const snapDistanceAtom = numberPreference(
  "timing.snapDistancePx",
  8,
  0,
  100,
);
export const snapFramesAtom = booleanPreference("timing.snapFrames", true);
export const snapLinesAtom = booleanPreference("timing.snapLines", true);
export const snapPlayheadAtom = booleanPreference("timing.snapPlayhead", true);

/** "preserve" keeps the selection while the playhead moves; "follow" selects the line under the playhead. */
export type PlayheadSelectionMode = "preserve" | "follow";
export const playheadSelectionAtom = preference<PlayheadSelectionMode>(
  "timing.playheadSelection",
  "preserve",
  (value): value is PlayheadSelectionMode =>
    value === "preserve" || value === "follow",
);

export type WheelZoomMode = "modifier" | "wheel" | "off";
export const wheelZoomAtom = preference<WheelZoomMode>(
  "timeline.wheelZoom",
  "modifier",
  (value): value is WheelZoomMode =>
    value === "modifier" || value === "wheel" || value === "off",
);
export const showInactiveLinesAtom = booleanPreference(
  "timeline.showInactiveLines",
  true,
);
export type WaveformAppearance = "neutral" | "accent";
export const waveformAppearanceAtom = preference<WaveformAppearance>(
  "timeline.waveformAppearance",
  "neutral",
  (value): value is WaveformAppearance =>
    value === "neutral" || value === "accent",
);
export type SoftBreakTag = "\\N" | "\\n";
export const softBreakTagAtom = preference<SoftBreakTag>(
  "editor.softBreakTag",
  "\\N",
  (value): value is SoftBreakTag => value === "\\N" || value === "\\n",
);
export const tagHighlightAtom = booleanPreference("editor.tagHighlight", true);
export const showLineBreakTagsAtom = booleanPreference(
  "editor.showLineBreakTags",
  true,
);

const syntaxColorPreference = (key: string, initial: SyntaxColor) =>
  preference<SyntaxColor>(
    `editor.syntaxColor.${key}`,
    initial,
    (value): value is SyntaxColor =>
      value === "default" ||
      (typeof value === "string" && MANTINE_COLOR_NAMES.includes(value)),
  );
/** One atom per syntax category. Each stores "default" or a Mantine palette name. */
export const syntaxColorAtoms = Object.fromEntries(
  SYNTAX_CATEGORIES.map(({ key, defaultColor }) => [
    key,
    syntaxColorPreference(key, defaultColor),
  ]),
) as Record<SyntaxCategoryKey, ReturnType<typeof syntaxColorPreference>>;
export const syntaxColorsAtom = atom(
  (get) =>
    Object.fromEntries(
      SYNTAX_CATEGORIES.map(({ key }) => [key, get(syntaxColorAtoms[key])]),
    ) as Record<SyntaxCategoryKey, SyntaxColor>,
);
export const syntaxUnderlineEndpointsAtom = booleanPreference(
  "editor.syntaxUnderlineEndpoints",
  true,
);
export const tagHelpAtom = booleanPreference("editor.tagHelp", false);
export const lineLengthWarningAtom = numberPreference(
  "editor.lineLengthWarning",
  0,
  0,
  10000,
);
export const previewHeightLimitAtom = numberPreference(
  "advanced.previewHeightLimit",
  1080,
  144,
  4320,
);
export const defaultVideoZoomAtom = preference<number>(
  "video.defaultZoom",
  1,
  (value): value is number =>
    typeof value === "number" && [0.5, 0.75, 1, 1.5, 2].includes(value),
);
export const seekSelectedLineAtom = booleanPreference(
  "video.seekSelectedLine",
  false,
);
/** Starting volume of the media player, as a whole percentage. */
export const defaultVolumeAtom = numberPreference(
  "video.defaultVolume",
  100,
  0,
  100,
);
export const defaultMutedAtom = booleanPreference("video.defaultMuted", false);
export type ResolutionMismatchMode = "leave" | "ask" | "resample";
export const resolutionMismatchAtom = preference<ResolutionMismatchMode>(
  "video.resolutionMismatch",
  "ask",
  (value): value is ResolutionMismatchMode =>
    value === "leave" || value === "ask" || value === "resample",
);
/** "video" plays and draws the waveform from the video's own sound; "manual" asks for an audio file. */
export type AudioSourceMode = "video" | "manual";
export const audioSourceAtom = preference<AudioSourceMode>(
  "audio.source",
  "video",
  (value): value is AudioSourceMode => value === "video" || value === "manual",
);
/** Whether an attached audio track stays attached when a new video opens. */
export const keepAudioTrackAtom = booleanPreference(
  "audio.keepOnNewVideo",
  false,
);
export const waveformDensityAtom = preference<number>(
  "advanced.waveformDensity",
  100,
  (value): value is number =>
    typeof value === "number" && [50, 100, 200].includes(value),
);
export const spectrumQualityAtom = preference<number>(
  "timeline.spectrumQuality",
  30,
  (value): value is number =>
    typeof value === "number" && [15, 30, 60].includes(value),
);

const stringPreference = (key: string, initial: string) =>
  preference<string>(
    key,
    initial,
    (value): value is string => typeof value === "string",
  );

export type AssVersion = "v4.00+" | "v4.00";
export const newFileAssVersionAtom = preference<AssVersion>(
  "newFile.assVersion",
  "v4.00+",
  (value): value is AssVersion => value === "v4.00+" || value === "v4.00",
);
export const newFilePlayResXAtom = numberPreference(
  "newFile.playResX",
  1920,
  16,
  16384,
);
export const newFilePlayResYAtom = numberPreference(
  "newFile.playResY",
  1080,
  16,
  16384,
);
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): value is T =>
    (values as readonly unknown[]).includes(value);
export const newFileTitleAtom = stringPreference("newFile.title", "");
export const newFileOriginalScriptAtom = stringPreference(
  "newFile.originalScript",
  "",
);
export const newFileWrapStyleAtom = preference<WrapStyle>(
  "newFile.wrapStyle",
  "0",
  oneOf(WRAP_STYLE_VALUES),
);
export const newFileYCbCrMatrixAtom = preference<YcbcrMatrix>(
  "newFile.yCbCrMatrix",
  "None",
  oneOf(YCBCR_MATRIX_VALUES),
);
export const newFileScaledBorderAndShadowAtom = booleanPreference(
  "newFile.scaledBorderAndShadow",
  true,
);
export const exportBomAtom = booleanPreference("export.bom", false);
export type LineEnding = "lf" | "crlf";
export const exportLineEndingAtom = preference<LineEnding>(
  "export.lineEnding",
  "lf",
  (value): value is LineEnding => value === "lf" || value === "crlf",
);
export const exportFolderAtom = stringPreference("export.folder", "");
export const exportFileNamePatternAtom = stringPreference(
  "export.fileNamePattern",
  "{video}.ass",
);
export const exportConfirmOverwriteAtom = booleanPreference(
  "export.confirmOverwrite",
  true,
);

/** Whether a new subtitle copies the style, actor and effect of the selected subtitle. */
export const inheritStyleAtom = booleanPreference("editor.inheritStyle", true);
export const inheritActorAtom = booleanPreference("editor.inheritActor", true);
export const inheritEffectAtom = booleanPreference(
  "editor.inheritEffect",
  true,
);
export const confirmDeleteAtom = booleanPreference(
  "editor.confirmDelete",
  true,
);

/** Fixed style for new subtitles. Null follows the selected subtitle. */
export const newSubtitleStyleAtom = preference<string | null>(
  "editor.newSubtitleStyle",
  null,
  (value): value is string | null =>
    value === null || typeof value === "string",
);
/** Fixed actor for new subtitles. Null follows the selected subtitle. */
export const newSubtitleActorAtom = preference<string | null>(
  "editor.newSubtitleActor",
  null,
  (value): value is string | null =>
    value === null || typeof value === "string",
);
/** Fixed layer for new subtitles. Null follows the selected subtitle. */
export const newSubtitleLayerAtom = preference<number | null>(
  "editor.newSubtitleLayer",
  null,
  (value): value is number | null =>
    value === null ||
    (typeof value === "number" && Number.isInteger(value) && value >= 0),
);

/** Milliseconds played before a subtitle's start when playing it. */
export const preRollMsAtom = numberPreference(
  "playback.preRollMs",
  0,
  0,
  10000,
);
/** Whether playing a subtitle or selection repeats until stopped. */
export const loopSelectionAtom = booleanPreference(
  "playback.loopSelection",
  false,
);

/** Kanji Timer: suggest destination and source lengths from romaji and kana matches. */
export const kanjiInterpolationAtom = booleanPreference(
  "kanjiTimer.interpolation",
  true,
);

export const hardwareDecodingAtom = booleanPreference(
  "video.hardwareDecoding",
  false,
);
