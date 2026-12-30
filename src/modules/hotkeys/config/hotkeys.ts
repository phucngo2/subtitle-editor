export type HotkeyCategory =
  | "File"
  | "Edit"
  | "Subtitles"
  | "Playback"
  | "Navigation"
  | "View"
  | "App"
  | "Kanji Timer";

export type HotkeyDefinition = {
  readonly id: string;
  readonly label: string;
  readonly category: HotkeyCategory;
  /** Default bindings. The first one is the primary hotkey shown in menus and tooltips. */
  readonly keys: readonly string[];
};

/**
 * Every editor action that has a keyboard shortcut. Bindings use the format made by eventToBinding,
 * for example "mod+shift+s" (mod is Ctrl on Windows and Linux, Cmd on macOS).
 * Most defaults follow Aegisub's shortcuts. Where Aegisub uses a key for another action,
 * that action moved to a new key.
 */
export const HOTKEYS = [
  { id: "file.new", label: "New", category: "File", keys: ["mod+n"] },
  {
    id: "file.open",
    label: "Open media",
    category: "File",
    keys: ["mod+o", "mod+0"],
  },
  { id: "file.save", label: "Save", category: "File", keys: ["mod+s", "f2"] },
  {
    id: "file.saveAs",
    label: "Save As",
    category: "File",
    keys: ["mod+shift+s"],
  },
  { id: "app.quit", label: "Quit", category: "App", keys: ["mod+q"] },

  { id: "edit.undo", label: "Undo", category: "Edit", keys: ["mod+z"] },
  {
    id: "edit.redo",
    label: "Redo",
    category: "Edit",
    keys: ["mod+y", "mod+shift+z"],
  },
  { id: "edit.cut", label: "Cut", category: "Edit", keys: ["mod+x"] },
  { id: "edit.copy", label: "Copy", category: "Edit", keys: ["mod+c"] },
  { id: "edit.paste", label: "Paste", category: "Edit", keys: ["mod+v"] },
  {
    id: "edit.selectAll",
    label: "Select all",
    category: "Edit",
    keys: ["mod+a"],
  },
  {
    id: "edit.delete",
    label: "Delete subtitles",
    category: "Edit",
    keys: ["mod+delete", "mod+backspace"],
  },
  {
    id: "edit.duplicate",
    label: "Duplicate",
    category: "Edit",
    keys: ["mod+d"],
  },
  {
    id: "edit.duplicateBackward",
    label: "Duplicate and shift backward",
    category: "Edit",
    keys: ["mod+shift+d"],
  },
  {
    id: "edit.pasteOver",
    label: "Paste over",
    category: "Edit",
    keys: ["mod+shift+v"],
  },
  {
    id: "edit.join",
    label: "Join subtitles",
    category: "Edit",
    keys: ["mod+j"],
  },
  {
    id: "edit.find",
    label: "Find & Replace",
    category: "Edit",
    keys: ["mod+f", "mod+h"],
  },
  {
    id: "edit.timeShift",
    label: "Time Shift",
    category: "Edit",
    keys: ["mod+i"],
  },
  // Aegisub uses C and V for lead in and lead out. Both open the Lead In / Out dialog here.
  {
    id: "edit.leadIn",
    label: "Lead In",
    category: "Edit",
    keys: ["c"],
  },
  {
    id: "edit.leadOut",
    label: "Lead Out",
    category: "Edit",
    keys: ["v"],
  },

  {
    id: "subtitle.insertFollowing",
    label: "Insert following subtitle",
    category: "Subtitles",
    keys: ["enter"],
  },
  {
    id: "subtitle.insertBefore",
    label: "Insert preceding subtitle",
    category: "Subtitles",
    keys: [],
  },
  {
    id: "subtitle.split",
    label: "Split at playhead",
    category: "Subtitles",
    keys: ["s"],
  },
  {
    id: "subtitle.setStart",
    label: "Set start to playhead",
    category: "Subtitles",
    keys: ["mod+6"],
  },
  {
    id: "subtitle.setEnd",
    label: "Set end to playhead",
    category: "Subtitles",
    keys: ["mod+7"],
  },
  {
    id: "subtitle.swap",
    label: "Swap text of two lines",
    category: "Subtitles",
    keys: [],
  },
  {
    id: "subtitle.toggleComment",
    label: "Toggle comment",
    category: "Subtitles",
    keys: ["mod+shift+c"],
  },
  {
    id: "subtitle.startFrameBack",
    label: "Start back one frame",
    category: "Subtitles",
    keys: ["mod+alt+arrowleft"],
  },
  {
    id: "subtitle.startFrameForward",
    label: "Start forward one frame",
    category: "Subtitles",
    keys: ["mod+alt+arrowright"],
  },
  {
    id: "subtitle.endFrameBack",
    label: "End back one frame",
    category: "Subtitles",
    keys: ["mod+alt+arrowup"],
  },
  {
    id: "subtitle.endFrameForward",
    label: "End forward one frame",
    category: "Subtitles",
    keys: ["mod+alt+arrowdown"],
  },
  {
    id: "subtitle.moveUp",
    label: "Select previous subtitle",
    category: "Subtitles",
    keys: ["alt+arrowup", "mod+numpad8"],
  },
  {
    id: "subtitle.moveDown",
    label: "Select next subtitle",
    category: "Subtitles",
    keys: ["alt+arrowdown", "mod+numpad2"],
  },

  {
    id: "playback.toggle",
    label: "Play / pause",
    category: "Playback",
    keys: ["space", "mod+p"],
  },
  {
    id: "playback.playSelection",
    label: "Play selected lines",
    category: "Playback",
    keys: ["shift+space"],
  },
  {
    id: "playback.playSelectionToEnd",
    label: "Play selected lines to end",
    category: "Playback",
    keys: ["alt+space"],
  },
  {
    id: "playback.playLine",
    label: "Play current line",
    category: "Playback",
    keys: ["r"],
  },
  {
    id: "playback.playBefore",
    label: "Play 500 ms before start",
    category: "Playback",
    keys: ["q"],
  },
  {
    id: "playback.playAfter",
    label: "Play 500 ms after end",
    category: "Playback",
    keys: ["w"],
  },
  {
    id: "playback.playFirst",
    label: "Play first 500 ms",
    category: "Playback",
    keys: ["e"],
  },
  {
    id: "playback.playLast",
    label: "Play last 500 ms",
    category: "Playback",
    keys: ["d"],
  },
  {
    id: "timing.commitNext",
    label: "Commit and go to next line",
    category: "Subtitles",
    keys: ["g"],
  },

  {
    id: "nav.framePrev",
    label: "Previous frame",
    category: "Navigation",
    keys: ["arrowleft", "mod+numpad4"],
  },
  {
    id: "nav.frameNext",
    label: "Next frame",
    category: "Navigation",
    keys: ["arrowright", "mod+numpad6"],
  },
  {
    id: "nav.boundaryPrev",
    label: "Previous subtitle edge",
    category: "Navigation",
    keys: ["mod+arrowleft"],
  },
  {
    id: "nav.boundaryNext",
    label: "Next subtitle edge",
    category: "Navigation",
    keys: ["mod+arrowright"],
  },
  {
    id: "nav.jumpPrev",
    label: "Jump back 5 seconds",
    category: "Navigation",
    keys: ["alt+arrowleft"],
  },
  {
    id: "nav.jumpNext",
    label: "Jump forward 5 seconds",
    category: "Navigation",
    keys: ["alt+arrowright"],
  },
  {
    id: "nav.gotoStart",
    label: "Go to subtitle start",
    category: "Navigation",
    keys: ["mod+1"],
  },
  {
    id: "nav.gotoEnd",
    label: "Go to subtitle end",
    category: "Navigation",
    keys: ["mod+2"],
  },
  {
    id: "nav.goTo",
    label: "Go to line or time",
    category: "Navigation",
    keys: ["mod+g"],
  },

  {
    id: "karaoke.tapMark",
    label: "Karaoke tap timing: mark syllable end",
    category: "Subtitles",
    keys: ["m"],
  },
  {
    id: "karaoke.tapUndo",
    label: "Karaoke tap timing: undo last mark",
    category: "Subtitles",
    keys: ["backspace"],
  },
  {
    id: "view.karaokeMode",
    label: "Toggle karaoke mode",
    category: "View",
    keys: ["k"],
  },
  {
    id: "view.zoomIn",
    label: "Zoom in",
    category: "View",
    keys: ["mod+numpadadd"],
  },
  {
    id: "view.zoomOut",
    label: "Zoom out",
    category: "View",
    keys: ["mod+numpadsubtract"],
  },
  {
    id: "view.reload",
    label: "Reload app",
    category: "App",
    keys: ["f5", "mod+r"],
  },
  {
    id: "view.hardReload",
    label: "Hard reload app",
    category: "App",
    keys: ["shift+f5", "mod+shift+r"],
  },
  {
    id: "kanji.accept",
    label: "Kanji Timer: accept group",
    category: "Kanji Timer",
    keys: ["enter"],
  },
  {
    id: "kanji.undo",
    label: "Kanji Timer: undo last group",
    category: "Kanji Timer",
    keys: ["backspace"],
  },
  {
    id: "kanji.destShorter",
    label: "Kanji Timer: shorten destination highlight",
    category: "Kanji Timer",
    keys: ["arrowleft"],
  },
  {
    id: "kanji.destLonger",
    label: "Kanji Timer: lengthen destination highlight",
    category: "Kanji Timer",
    keys: ["arrowright"],
  },
  {
    id: "kanji.srcLonger",
    label: "Kanji Timer: lengthen source highlight",
    category: "Kanji Timer",
    keys: ["arrowup"],
  },
  {
    id: "kanji.srcShorter",
    label: "Kanji Timer: shorten source highlight",
    category: "Kanji Timer",
    keys: ["arrowdown"],
  },
] as const satisfies readonly HotkeyDefinition[];

export type HotkeyId = (typeof HOTKEYS)[number]["id"];

/** Actions that still run while focus is in a text field, such as Save while editing a subtitle. */
export const GLOBAL_HOTKEYS: ReadonlySet<HotkeyId> = new Set<HotkeyId>([
  "file.save",
  "file.saveAs",
  "app.quit",
  "view.reload",
  "view.hardReload",
]);

export const HOTKEY_CATEGORIES: readonly HotkeyCategory[] = [
  "File",
  "Edit",
  "Subtitles",
  "Playback",
  "Navigation",
  "View",
  "App",
  "Kanji Timer",
];
