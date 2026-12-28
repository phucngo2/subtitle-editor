import {
  Autocomplete,
  Group,
  Input,
  NumberInput,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { Bold, Italic, Strikethrough, Underline } from "lucide-react";
import { useAtomValue } from "jotai";
import { useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { cpsThresholdsAtom } from "../../state/cps";
import { spellCheckAtom } from "../../state/spellCheck";
import {
  showCharacterCountAtom,
  showCpsAtom,
  showLineFieldsAtom,
  showLongestLineAtom,
} from "../../state/subtitleStats";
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
import { FuriganaPopover } from "./FuriganaPopover";
import { HighlightedTextarea } from "./HighlightedTextarea";
import { TIME_FIELD_WIDTH, TimeField } from "./TimeField";

type SubtitlePanelProps = {
  item: SubtitleItem | null;
  styleNames: string[];
  selectedStyle: string | null;
  onStyleChange: (style: string) => void;
  /** `coalesceKey` merges consecutive text edits from one editing session into one undo step. */
  onChange: (patch: Partial<SubtitleItem>, coalesceKey?: string) => void;
  /** Applies layer, actor, effect or margin changes to every selected subtitle. */
  onSelectionChange: (
    patch: Partial<Omit<SubtitleItem, "id">>,
    coalesceKey?: string,
  ) => void;
  /** Actor names already used in the script, offered as suggestions. */
  actorNames: string[];
  /** Selects the previous (-1) or next (1) subtitle from the text box. */
  onStepSelection: (step: number) => void;
};

type NumberField = "layer" | "marginL" | "marginR" | "marginV";

const NUMBER_FIELDS: { field: NumberField; label: string; title: string }[] = [
  { field: "layer", label: "Layer", title: "Higher layers draw on top" },
  {
    field: "marginL",
    label: "Left",
    title: "Left margin. 0 uses the style's margin",
  },
  {
    field: "marginR",
    label: "Right",
    title: "Right margin. 0 uses the style's margin",
  },
  {
    field: "marginV",
    label: "Vert",
    title: "Vertical margin. 0 uses the style's margin",
  },
];

const MAX_LINE_NUMBER = 9999;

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
  onSelectionChange,
  actorNames,
  onStepSelection,
}: SubtitlePanelProps) => {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const cpsThresholds = useAtomValue(cpsThresholdsAtom);
  const spellCheck = useAtomValue(spellCheckAtom);
  const showCharacterCount = useAtomValue(showCharacterCountAtom);
  const showLongestLine = useAtomValue(showLongestLineAtom);
  const showCps = useAtomValue(showCpsAtom);
  const showLineFields = useAtomValue(showLineFieldsAtom);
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

  const renderNumberField = ({
    field,
    label,
    title,
  }: (typeof NUMBER_FIELDS)[number]) => (
    <NumberInput
      key={field}
      className="subtitle-line-number"
      label={label}
      title={title}
      disabled={!item}
      min={0}
      max={MAX_LINE_NUMBER}
      allowDecimal={false}
      allowNegative={false}
      hideControls
      value={item?.[field] ?? 0}
      onChange={(value) =>
        onSelectionChange({ [field]: Number(value) || 0 }, `${field}:${itemId}`)
      }
    />
  );

  return (
    <Stack className="subtitle-panel" gap="sm">
      <Stack className="subtitle-box" gap="sm">
        <Group align="flex-end" gap="xs" wrap="wrap">
          <Group
            className="subtitle-fields"
            align="flex-start"
            gap="xs"
            wrap="nowrap"
          >
            <Select
              label="Style"
              w={STYLE_FIELD_WIDTH}
              disabled={!item}
              data={styleNames}
              value={selectedStyle}
              placeholder="(Empty)"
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
              w={TIME_FIELD_WIDTH}
              disabled={!item}
              readOnly
              value={formatAssTimeMs(
                Math.max(0, (item?.end ?? 0) - (item?.start ?? 0)),
              )}
            />
            <Input.Wrapper label="Comment">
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
            <FuriganaPopover
              disabled={!item}
              textareaRef={textRef}
              text={item?.text ?? ""}
              durationMs={item ? item.end - item.start : 0}
              onCommit={(text) => onChange({ text })}
            />
          </Group>
        </Group>
        {showLineFields && (
          <Group
            className="subtitle-line-fields"
            align="flex-start"
            gap="xs"
            wrap="nowrap"
          >
            {renderNumberField(NUMBER_FIELDS[0])}
            <Autocomplete
              className="subtitle-line-text"
              label="Actor"
              disabled={!item}
              data={actorNames}
              value={item?.name ?? ""}
              onChange={(name) => onSelectionChange({ name }, `name:${itemId}`)}
            />
            <TextInput
              className="subtitle-line-text"
              label="Effect"
              disabled={!item}
              value={item?.effect ?? ""}
              onChange={(e) =>
                onSelectionChange(
                  { effect: e.currentTarget.value },
                  `effect:${itemId}`,
                )
              }
            />
            {NUMBER_FIELDS.slice(1).map(renderNumberField)}
          </Group>
        )}
        <div className="subtitle-text-field">
          <HighlightedTextarea
            textareaRef={textRef}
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
          <Group className="subtitle-text-total" gap="sm">
            {showCharacterCount && (
              <Text size="xs" c="dimmed">
                Characters:{" "}
                {visibleCharCount(item?.text ?? "").toLocaleString()}
              </Text>
            )}
            {item && showLongestLine && (
              <Text size="xs" c="dimmed">
                LLL: {longestLineLength(item.text).toLocaleString()}
              </Text>
            )}
            {item && showCps && (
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
