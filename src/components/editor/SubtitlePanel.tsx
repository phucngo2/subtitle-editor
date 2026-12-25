import {
  Group,
  Input,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { Bold, Italic, Music, Strikethrough, Underline } from "lucide-react";
import { useAtomValue } from "jotai";
import { useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Karaoke } from "../../screens/editor/hooks/useKaraoke";
import { cpsThresholdsAtom } from "../../state/cps";
import { spellCheckAtom } from "../../state/spellCheck";
import { useHotkeyLabels } from "../../hooks/useHotkeyLabels";
import { formatAssTimeMs } from "../../utils/ass/ass";
import type { SubtitleItem } from "../../utils/ass/types";
import {
  cpsLevel,
  longestLineLength,
  subtitleCharsPerSecond,
  visibleCharCount,
  wrapSelection,
} from "../../utils/editor/subtitles";
import { MIN_SUBTITLE_MS } from "../../utils/editor/timeline";
import { IconButton } from "../IconButton";
import { ColorPopover } from "./ColorPopover";
import { KaraokePanel } from "./KaraokePanel";
import { TIME_FIELD_WIDTH, TimeField } from "./TimeField";

type SubtitlePanelProps = {
  item: SubtitleItem | null;
  styleNames: string[];
  selectedStyle: string | null;
  onStyleChange: (style: string) => void;
  /** `coalesceKey` merges consecutive text edits from one editing session into one undo step. */
  onChange: (patch: Partial<SubtitleItem>, coalesceKey?: string) => void;
  /** Selects the previous (-1) or next (1) subtitle from the text box. */
  onStepSelection: (step: number) => void;
  karaoke?: Karaoke;
};

/** Shows ASS line breaks (\N) as real newlines so the text is easy to edit. */
const toDisplayText = (text: string) => text.replace(/\\[Nn]/g, "\n");
const toAssText = (text: string) => text.replace(/\r?\n/g, "\\N");

const STYLE_FIELD_WIDTH = 120;

export const SubtitlePanel = ({
  item,
  styleNames,
  selectedStyle,
  onStyleChange,
  onChange,
  onStepSelection,
  karaoke,
}: SubtitlePanelProps) => {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const hotkey = useHotkeyLabels();
  const cpsThresholds = useAtomValue(cpsThresholdsAtom);
  const spellCheck = useAtomValue(spellCheckAtom);
  // Each focus starts a new text editing session, so typing is one undo step and a wrap button press is another.
  const sessionRef = useRef(0);

  const itemId = item?.id;

  const changeText = (text: string) => {
    onChange({ text: toAssText(text) }, `text:${itemId}:${sessionRef.current}`);
  };

  const applyWrap = (open: string, close: string) => {
    const el = textRef.current;
    if (!el || !item) return;
    sessionRef.current += 1;
    const display = toDisplayText(item.text);
    const wrapped = wrapSelection(
      display,
      el.selectionStart,
      el.selectionEnd,
      open,
      close,
    );
    changeText(wrapped.text);
    // Restore the selection after React re-renders the textarea.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(wrapped.start, wrapped.end);
    });
  };

  /** Ctrl/Cmd+Enter moves to the next subtitle, Alt+Up/Down to the previous or next one, keeping focus in the box. */
  const onTextKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onStepSelection(1);
    } else if (e.altKey && e.key === "ArrowUp") {
      e.preventDefault();
      onStepSelection(-1);
    } else if (e.altKey && e.key === "ArrowDown") {
      e.preventDefault();
      onStepSelection(1);
    }
  };

  return (
    <Stack className="subtitle-panel" gap="sm">
      <Stack className="subtitle-box" gap="sm">
        <Group align="flex-end" gap="md" wrap="wrap">
          <Group
            className="subtitle-fields"
            align="flex-start"
            gap="xs"
            wrap="nowrap"
          >
            <Select
              label="Style"
              size="xs"
              w={STYLE_FIELD_WIDTH}
              disabled={!item}
              data={styleNames}
              value={selectedStyle}
              placeholder="Mixed styles"
              allowDeselect={false}
              onChange={(style) => {
                if (style) onStyleChange(style);
              }}
            />
            <TimeField
              label="Start"
              ms={item?.start ?? 0}
              disabled={!item}
              // Moving Start past End shifts End so the block keeps its length instead of collapsing.
              onCommit={(start) => {
                if (!item) return;
                if (start <= item.end) return onChange({ start });
                const length = Math.max(item.end - item.start, MIN_SUBTITLE_MS);
                onChange({ start, end: start + length });
              }}
            />
            <TimeField
              label="End"
              ms={item?.end ?? 0}
              disabled={!item}
              // Moving End before Start shifts Start back, keeping the length and never going below 0.
              onCommit={(end) => {
                if (!item) return;
                if (end >= item.start) return onChange({ end });
                const length = Math.max(item.end - item.start, MIN_SUBTITLE_MS);
                const start = Math.max(0, end - length);
                onChange({
                  start,
                  end: Math.max(end, start + MIN_SUBTITLE_MS),
                });
              }}
            />
            <TextInput
              label="Duration"
              size="xs"
              w={TIME_FIELD_WIDTH}
              disabled={!item}
              readOnly
              value={formatAssTimeMs(
                Math.max(0, (item?.end ?? 0) - (item?.start ?? 0)),
              )}
            />
            <Input.Wrapper label="Comment" size="xs">
              <Group h={30} align="center">
                <Switch
                  aria-label="Comment"
                  disabled={!item}
                  checked={item?.comment ?? false}
                  onChange={(e) =>
                    onChange({ comment: e.currentTarget.checked })
                  }
                />
              </Group>
            </Input.Wrapper>
          </Group>
          <Group gap="xs" wrap="nowrap">
            <IconButton
              label="Bold"
              icon={Bold}
              disabled={!item}
              onClick={() => applyWrap("{\\b1}", "{\\b0}")}
            />
            <IconButton
              label="Italic"
              icon={Italic}
              disabled={!item}
              onClick={() => applyWrap("{\\i1}", "{\\i0}")}
            />
            <IconButton
              label="Underline"
              icon={Underline}
              disabled={!item}
              onClick={() => applyWrap("{\\u1}", "{\\u0}")}
            />
            <IconButton
              label="Strikethrough"
              icon={Strikethrough}
              disabled={!item}
              onClick={() => applyWrap("{\\s1}", "{\\s0}")}
            />
            <ColorPopover
              disabled={!item}
              onApply={(open, close) => applyWrap(open, close)}
            />
            {karaoke && (
              <IconButton
                label="Karaoke timing"
                shortcut={hotkey("subtitle.karaoke")}
                icon={Music}
                disabled={!item || (!karaoke.session && !karaoke.canStart)}
                pressed={karaoke.session !== null}
                onClick={() =>
                  karaoke.session ? karaoke.cancel() : karaoke.start()
                }
              />
            )}
          </Group>
        </Group>
        <div className="subtitle-text-field">
          {karaoke?.session ? (
            <KaraokePanel
              session={karaoke.session}
              tag={karaoke.tag}
              onTagChange={karaoke.setTag}
              onMark={karaoke.mark}
              onUndo={karaoke.undo}
              onApply={karaoke.commit}
              onCancel={karaoke.cancel}
            />
          ) : (
            <Textarea
              ref={textRef}
              autosize
              spellCheck={spellCheck}
              minRows={3}
              maxRows={3}
              disabled={!item}
              placeholder="Select a subtitle to edit its text and timing."
              value={toDisplayText(item?.text ?? "")}
              onFocus={() => {
                sessionRef.current += 1;
              }}
              onChange={(e) => changeText(e.currentTarget.value)}
              onKeyDown={onTextKeyDown}
            />
          )}
          <Group className="subtitle-text-total" gap="sm">
            <Text size="xs" c="dimmed">
              Characters: {visibleCharCount(item?.text ?? "").toLocaleString()}
            </Text>
            {item && (
              <Text size="xs" c="dimmed">
                LLL: {longestLineLength(item.text).toLocaleString()}
              </Text>
            )}
            {item && (
              <Text
                size="xs"
                c="dimmed"
                className={[
                  "subtitle-cps",
                  cpsLevel(subtitleCharsPerSecond(item), cpsThresholds) ?? "",
                ].join(" ")}
                title="Characters per second"
              >
                CPS: {subtitleCharsPerSecond(item) ?? "-"}
              </Text>
            )}
          </Group>
        </div>
      </Stack>
    </Stack>
  );
};
