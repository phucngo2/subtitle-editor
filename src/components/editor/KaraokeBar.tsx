import {
  Button,
  Group,
  Menu,
  NumberInput,
  SegmentedControl,
  Text,
  TextInput,
} from "@mantine/core";
import {
  Check,
  Eraser,
  Flag,
  Hand,
  MicVocal,
  Play,
  Scaling,
  Undo2,
  X,
} from "lucide-react";
import { useHotkeyLabels } from "../../hooks/useHotkeyLabels";
import { useEffect, useState, type MouseEvent } from "react";
import type { SubtitleItem } from "../../utils/ass/types";
import {
  createKaraoke,
  fitKaraoke,
  hasKaraoke,
  joinRange,
  joinSyllables,
  parseKaraoke,
  serializeKaraoke,
  setInlineFx,
  setKaraokeTag,
  splitSyllable,
  stripKaraoke,
  syllableTimes,
  totalDuration,
  visibleText,
  type KaraokeLine,
  type KaraokeTag,
  type SplitMode,
} from "../../utils/editor/karaoke";

type KaraokeBarProps = {
  /** Karaoke mode, toggled by the Karaoke button. */
  enabled: boolean;
  onToggle: () => void;
  /** The single selected line, or null. */
  item: SubtitleItem | null;
  /** Writes the line text; `coalesceKey` merges consecutive edits of one field into one undo step. */
  onCommit: (text: string, coalesceKey?: string) => void;
  onPlay: (range: { start: number; end: number }) => void;
  /** Tap timing: play the line and mark where each syllable ends. */
  tap?: KaraokeTapControls;
  /** Tap timing needs media to play. */
  canTap?: boolean;
};

export type KaraokeTapControls = {
  session: { lineId: string; endsMs: number[] } | null;
  start: (item: SubtitleItem) => void;
  mark: () => void;
  undo: () => void;
  apply: () => void;
  cancel: () => void;
  replay: () => void;
};

const TAGS: { value: KaraokeTag; label: string }[] = [
  { value: "k", label: "\\k" },
  { value: "kf", label: "\\kf" },
  { value: "ko", label: "\\ko" },
];

const AUTO_SPLITS: { mode: SplitMode; label: string; hint: string }[] = [
  { mode: "words", label: "Words", hint: "One syllable per word" },
  {
    mode: "romaji",
    label: "Syllables",
    hint: "Romanized Japanese morae (ka, n, chi); other scripts per character",
  },
  {
    mode: "characters",
    label: "Characters",
    hint: "One syllable per character",
  },
];

const seconds = (cs: number) => `${(cs / 100).toFixed(2)} s`;

/** The `\-name` set on this syllable itself, not inherited from an earlier one. */
const ownFx = (tags: string) => /\\-([^\\}]*)/.exec(tags)?.[1] ?? "";

/** A syllable's furigana reading, or an empty string. */
const furiOf = (text: string) =>
  visibleText(text).split(/[|｜]/)[1]?.trim() ?? "";

/** Main text of a syllable, without furigana. */
const mainText = (text: string) => visibleText(text).split(/[|｜]/, 1)[0];

/**
 * Aegisub's karaoke bar from the audio box. Karaoke turns karaoke timing on. Click syllables to
 * select and play them (Shift extends the selection) and Join merges the selection. Split edits
 * the syllable boundaries: click between letters to split, click a divider to join, then Accept
 * or Cancel. Right-click the bar to change the karaoke tag.
 */
export const KaraokeBar = ({
  enabled,
  onToggle,
  item,
  onCommit,
  onPlay,
  tap,
  canTap = false,
}: KaraokeBarProps) => {
  const [selection, setSelection] = useState({ from: 0, to: 0 });
  const [draft, setDraft] = useState<KaraokeLine | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const hotkey = useHotkeyLabels();
  const markShortcut = hotkey("karaoke.tapMark");
  const undoShortcut = hotkey("karaoke.tapUndo");
  const itemId = item?.id;
  useEffect(() => {
    setSelection({ from: 0, to: 0 });
    setDraft(null);
  }, [itemId, enabled]);
  // A tap session belongs to one line in karaoke mode; leaving either ends it without changes.
  const tapLineId = tap?.session?.lineId;
  useEffect(() => {
    if (tapLineId && (tapLineId !== itemId || !enabled)) tap?.cancel();
  }, [tapLineId, itemId, enabled]);

  const line = item && hasKaraoke(item.text) ? parseKaraoke(item.text) : null;
  const lineCs = item ? Math.round((item.end - item.start) / 10) : 0;
  const splitting = draft !== null && item !== null;
  const tapping = !!item && tap?.session?.lineId === item.id;
  const marks = tapping ? (tap?.session?.endsMs ?? []) : [];
  const low = Math.min(selection.from, selection.to);
  const high = Math.max(selection.from, selection.to);
  const count = line?.syllables.length ?? 0;
  const canJoin =
    enabled &&
    line !== null &&
    !splitting &&
    !tapping &&
    high > low &&
    high < count;
  const canSplit =
    enabled && item !== null && visibleText(item.text).trim() !== "";

  const commit = (next: KaraokeLine, coalesceKey?: string) =>
    onCommit(serializeKaraoke(next), coalesceKey);

  const startSplit = () => {
    if (!item) return;
    // A line without karaoke starts split at its spaces, like Aegisub.
    setDraft(
      line ?? createKaraoke(item.text, "words", item.end - item.start, true),
    );
  };

  const acceptSplit = () => {
    if (!draft || !item) return;
    const text = serializeKaraoke(draft);
    if (text !== item.text) onCommit(text);
    setDraft(null);
    setSelection({ from: 0, to: 0 });
  };

  const selectSyllable = (index: number, extend: boolean) => {
    if (!line || !item) return;
    const next = extend
      ? { from: selection.from, to: index }
      : { from: index, to: index };
    setSelection(next);
    const times = syllableTimes(line);
    const a = Math.min(next.from, next.to);
    const b = Math.max(next.from, next.to);
    onPlay({
      start: item.start + times[a].start,
      end: item.start + times[b].end,
    });
  };

  const openMenu = (e: MouseEvent) => {
    if (!line || splitting || tapping) return;
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY });
  };

  // Readings sit above every syllable once any has one, so the row heights line up.
  const hasFuri = !!line?.syllables.some((syl) => furiOf(syl.text));
  const renderArea = () => {
    if (!enabled || !item) return undefined;
    if (splitting && draft) {
      return draft.syllables.map((syl, index) => (
        <span key={index} className="karaoke-split-syllable">
          {index > 0 && (
            <button
              type="button"
              className="karaoke-divider removable"
              title="Click to remove this split"
              aria-label={`Remove the split before syllable ${index + 1}`}
              onClick={() => setDraft(joinSyllables(draft, index - 1))}
            />
          )}
          {Array.from(mainText(syl.text)).map((char, at) => (
            <span
              key={at}
              className={
                at > 0 ? "karaoke-letter splittable" : "karaoke-letter"
              }
              title={at > 0 ? "Click to split before this letter" : undefined}
              onClick={() =>
                at > 0 && setDraft(splitSyllable(draft, index, at))
              }
            >
              {char === " " ? "\u00a0" : char}
            </span>
          ))}
        </span>
      ));
    }
    if (!line)
      return (
        <Text size="sm" c="dimmed" className="karaoke-bar-hint">
          {visibleText(item.text) || "(empty)"} · no syllables yet, press Split
        </Text>
      );
    if (tapping)
      return line.syllables.map((syl, index) => (
        <div
          key={index}
          className={`karaoke-segment${index < marks.length ? " marked" : ""}${index === marks.length ? " current" : ""}`}
        >
          <span className="karaoke-segment-text">
            {mainText(syl.text).replace(/ /g, "\u00a0") || "\u00a0"}
          </span>
          <span className="karaoke-segment-meta">
            {index < marks.length
              ? `${(marks[index] / 1000).toFixed(2)} s`
              : "–"}
          </span>
        </div>
      ));
    return line.syllables.map((syl, index) => (
      <button
        key={index}
        type="button"
        className={`karaoke-segment${index >= low && index <= high ? " selected" : ""}`}
        title={`${syl.duration} cs${ownFx(syl.tags) ? ` · fx ${ownFx(syl.tags)}` : ""}`}
        onClick={(e) => selectSyllable(index, e.shiftKey)}
      >
        {hasFuri && (
          <span className="karaoke-segment-furi">
            {furiOf(syl.text) || "\u00a0"}
          </span>
        )}
        <span className="karaoke-segment-text">
          {mainText(syl.text).replace(/ /g, "\u00a0") || "\u00a0"}
        </span>
        <span className="karaoke-segment-meta">{syl.duration}</span>
      </button>
    ));
  };

  const current = line ? Math.min(high, line.syllables.length - 1) : 0;
  const syllable = line?.syllables[current];
  const total = line ? totalDuration(line) : 0;
  const tags = new Set(line?.syllables.map((syl) => syl.tag));

  return (
    <div className="karaoke-bar">
      <Group gap="xs" wrap="wrap" align="stretch">
        <Button
          variant={enabled ? "filled" : "default"}
          aria-pressed={enabled}
          leftSection={<MicVocal size={16} aria-hidden="true" />}
          onClick={onToggle}
        >
          Karaoke
        </Button>
        {tapping && tap ? (
          <>
            <Button
              variant="default"
              leftSection={<Play size={16} aria-hidden="true" />}
              title="Play the line again from its start"
              onClick={tap.replay}
            >
              Replay
            </Button>
            <Button
              leftSection={<Flag size={16} aria-hidden="true" />}
              title={`Mark the end of the current syllable${markShortcut ? ` (${markShortcut})` : ""}`}
              disabled={marks.length >= count}
              onClick={tap.mark}
            >
              Mark
            </Button>
            <Button
              variant="default"
              leftSection={<Undo2 size={16} aria-hidden="true" />}
              title={`Undo the last mark${undoShortcut ? ` (${undoShortcut})` : ""}`}
              disabled={marks.length === 0}
              onClick={tap.undo}
            >
              Undo
            </Button>
            <Button
              variant="default"
              leftSection={<X size={16} aria-hidden="true" />}
              title="Stop tap timing without changing the line"
              onClick={tap.cancel}
            >
              Cancel
            </Button>
            <Button
              leftSection={<Check size={16} aria-hidden="true" />}
              title="Write the marked timing to the line. Unmarked syllables share the time left."
              disabled={marks.length === 0}
              onClick={tap.apply}
            >
              Apply
            </Button>
          </>
        ) : splitting ? (
          <>
            <Button
              variant="default"
              leftSection={<X size={16} aria-hidden="true" />}
              title="Discard all uncommitted splits"
              onClick={() => setDraft(null)}
            >
              Cancel
            </Button>
            <Button
              leftSection={<Check size={16} aria-hidden="true" />}
              title="Commit splits"
              disabled={
                !!draft && !!item && serializeKaraoke(draft) === item.text
              }
              onClick={acceptSplit}
            >
              Accept
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="default"
              disabled={!canJoin}
              title="Join the selected syllables (Shift-click to select several)"
              onClick={() => {
                if (!line) return;
                commit(joinRange(line, low, high));
                setSelection({ from: low, to: low });
              }}
            >
              Join
            </Button>
            <Button
              variant="default"
              disabled={!canSplit}
              title="Edit syllable splits"
              onClick={startSplit}
            >
              Split
            </Button>
            {tap && (
              <Button
                variant="default"
                leftSection={<Hand size={16} aria-hidden="true" />}
                disabled={!canSplit || !canTap}
                title={
                  canTap
                    ? "Time by ear: the line plays and you mark where each syllable ends"
                    : "Open media to time syllables by ear"
                }
                onClick={() => item && tap.start(item)}
              >
                Tap
              </Button>
            )}
          </>
        )}
        <div
          className={`karaoke-bar-area${splitting ? " splitting" : ""}`}
          role={splitting ? "group" : "listbox"}
          aria-label={splitting ? "Syllable splits" : "Syllables"}
          onContextMenu={openMenu}
        >
          {renderArea()}
        </div>
      </Group>

      <Menu
        opened={menu !== null}
        onChange={(opened) => !opened && setMenu(null)}
        position="bottom-start"
        withinPortal
      >
        <Menu.Target>
          <span
            aria-hidden="true"
            style={{ position: "fixed", left: menu?.x ?? 0, top: menu?.y ?? 0 }}
          />
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>Karaoke tag</Menu.Label>
          {TAGS.map((tag) => (
            <Menu.Item
              key={tag.value}
              leftSection={
                tags.size === 1 && tags.has(tag.value) ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <span style={{ width: 16 }} />
                )
              }
              onClick={() => line && commit(setKaraokeTag(line, tag.value))}
            >
              Change karaoke tag to {tag.label}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>

      {enabled && splitting && item && (
        <Group gap="xs" wrap="wrap">
          <Text size="xs" c="dimmed">
            Click between letters to split, click a divider to remove it. Auto
            split:
          </Text>
          {AUTO_SPLITS.map(({ mode, label, hint }) => (
            <Button
              key={mode}
              size="compact-xs"
              variant="subtle"
              title={hint}
              onClick={() =>
                setDraft(
                  createKaraoke(
                    stripKaraoke(item.text),
                    mode,
                    item.end - item.start,
                    mode === "words",
                  ),
                )
              }
            >
              {label}
            </Button>
          ))}
        </Group>
      )}

      {enabled && tapping && (
        <Text size="xs" c="dimmed">
          Press Mark{markShortcut ? ` (${markShortcut})` : ""} as each syllable
          ends. {marks.length} of {count} marked.
        </Text>
      )}

      {enabled && !splitting && !tapping && line && syllable && item && (
        <Group
          className="karaoke-bar-details"
          gap="xs"
          wrap="wrap"
          justify="space-between"
        >
          <Group className="karaoke-bar-settings" gap="xs" wrap="nowrap">
            <SegmentedControl
              aria-label="Karaoke tag"
              value={tags.size === 1 ? line.syllables[0].tag : ""}
              onChange={(value) =>
                commit(setKaraokeTag(line, value as KaraokeTag))
              }
              data={TAGS}
            />
            <NumberInput
              className="karaoke-field"
              aria-label={`Syllable ${current + 1} length in centiseconds`}
              leftSection={<Text size="xs">cs</Text>}
              min={0}
              max={100000}
              allowDecimal={false}
              allowNegative={false}
              value={syllable.duration}
              onChange={(value) => {
                const syllables = [...line.syllables];
                syllables[current] = {
                  ...syllable,
                  duration: Number(value) || 0,
                };
                commit({ ...line, syllables }, `kdur:${item.id}:${current}`);
              }}
            />
            <TextInput
              className="karaoke-field"
              aria-label="Inline-fx"
              placeholder="Inline-fx (\-name)"
              value={ownFx(syllable.tags)}
              onChange={(e) =>
                commit(
                  setInlineFx(line, current, e.currentTarget.value),
                  `fx:${item.id}:${current}`,
                )
              }
            />
          </Group>
          <Group gap="xs" wrap="nowrap">
            <Text size="sm" c={total === lineCs ? "dimmed" : "orange"}>
              {seconds(total)} of {seconds(lineCs)}
            </Text>
            <Button
              variant="default"
              leftSection={<Scaling size={16} aria-hidden="true" />}
              disabled={total === lineCs}
              title="Scale the syllables so they fill the line exactly"
              onClick={() => commit(fitKaraoke(line, lineCs))}
            >
              Fit
            </Button>
            <Button
              variant="default"
              leftSection={<Eraser size={16} aria-hidden="true" />}
              title="Remove the karaoke tags and keep the text"
              onClick={() => onCommit(stripKaraoke(item.text))}
            >
              Clear
            </Button>
          </Group>
        </Group>
      )}
    </div>
  );
};
