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
import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { cpsThresholdsAtom } from "@/modules/subtitles/state/cps";
import { spellCheckAtom } from "@/modules/subtitles/state/spellCheck";
import {
  showCharacterCountAtom,
  showCpsAtom,
  showLineFieldsAtom,
  showLongestLineAtom,
} from "@/modules/subtitles/state/subtitleStats";
import { formatAssTimeMs } from "@/modules/ass/utils/ass";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import {
  cpsLevel,
  longestLineLength,
  subtitleCharsPerSecond,
  visibleCharCount,
  wrapSelection,
} from "@/modules/subtitles/utils/subtitles";
import { MIN_SUBTITLE_MS } from "@/modules/timeline/utils/timeline";
import { IconButton } from "@/components/IconButton";
import { ColorPopover } from "@/modules/typesetting/components/ColorPopover";
import { FuriganaPopover } from "@/modules/karaoke/components/FuriganaPopover";
import { HighlightedTextarea } from "@/components/HighlightedTextarea";
import { TIME_FIELD_WIDTH, TimeField } from "@/components/TimeField";
import { LINE_NUMBER_FIELDS } from "@/modules/editor/config/editor";
import {
  lineLengthWarningAtom,
  softBreakTagAtom,
  tagHelpAtom,
  tagHighlightAtom,
  showLineBreakTagsAtom,
} from "@/modules/settings/state/preferences";
import {
  tagHelpAt,
  tagSuggestionsAt,
  type TagSuggestion,
} from "@/modules/ass/utils/tagHelp";
import {
  TAG_SUGGESTIONS_WIDTH,
  TagSuggestionList,
} from "@/modules/ass/components/TagSuggestionList";
import { caretCoordinates } from "@/components/caretCoordinates";
import { isKaraokeTemplateEffect } from "@/modules/ass/utils/tagHighlight";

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
  /** Enter in the text box inserts a new subtitle after the active one. */
  onInsertFollowing: () => void;
};

const MAX_LINE_NUMBER = 9999;

/** Shows \N and \n as text when `showTags` is set; otherwise shows each \N as a newline. Override blocks stay verbatim. */
const toDisplayText = (text: string, showTags: boolean) =>
  showTags
    ? text
    : text
        .split(/(\{[^}]*\})/g)
        .map((part, index) =>
          index % 2 === 0 ? part.replace(/\\N/g, "\n") : part,
        )
        .join("");
const toAssText = (text: string) => text.replace(/\r?\n/g, "\\N");

const STYLE_FIELD_WIDTH = 120;
const TAG_HELP_WIDTH = 260;

type TagHelpState = {
  text: string;
  top: number;
  left: number;
};

type TagSuggestState = {
  /** Index of the backslash that starts the tag being typed. */
  start: number;
  items: TagSuggestion[];
  index: number;
  top: number;
  left: number;
};

export const SubtitlePanel = ({
  item,
  styleNames,
  selectedStyle,
  onStyleChange,
  onChange,
  onSelectionChange,
  actorNames,
  onStepSelection,
  onInsertFollowing,
}: SubtitlePanelProps) => {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const cpsThresholds = useAtomValue(cpsThresholdsAtom);
  const spellCheck = useAtomValue(spellCheckAtom);
  const showCharacterCount = useAtomValue(showCharacterCountAtom);
  const showLongestLine = useAtomValue(showLongestLineAtom);
  const showCps = useAtomValue(showCpsAtom);
  const showLineFields = useAtomValue(showLineFieldsAtom);
  const softBreakTag = useAtomValue(softBreakTagAtom);
  const lineLengthWarning = useAtomValue(lineLengthWarningAtom);
  const highlightTags = useAtomValue(tagHighlightAtom);
  const helpEnabled = useAtomValue(tagHelpAtom);
  const showTags = useAtomValue(showLineBreakTagsAtom);
  const [tagHelp, setTagHelp] = useState<TagHelpState | null>(null);
  const [suggest, setSuggest] = useState<TagSuggestState | null>(null);
  // Each focus starts a new text editing session, so typing is one undo step and a wrap button press is another.
  const sessionRef = useRef(0);

  const itemId = item?.id;

  const changeText = (text: string) => {
    onChange({ text: toAssText(text) }, `text:${itemId}:${sessionRef.current}`);
  };
  const updateAssist = (el: HTMLTextAreaElement) => {
    const collapsed = el.selectionStart === el.selectionEnd;
    const found =
      helpEnabled && collapsed
        ? tagSuggestionsAt(el.value, el.selectionStart)
        : null;
    if (found) {
      const coords = caretCoordinates(el, found.start);
      setSuggest({
        items: found.items,
        start: found.start,
        index: 0,
        top: coords.top + coords.height + 2,
        left: Math.max(
          0,
          Math.min(coords.left, el.clientWidth - TAG_SUGGESTIONS_WIDTH),
        ),
      });
      setTagHelp(null);
      return;
    }
    setSuggest(null);
    const text =
      helpEnabled && collapsed ? tagHelpAt(el.value, el.selectionStart) : null;
    if (!text) {
      setTagHelp(null);
      return;
    }
    const coords = caretCoordinates(el, el.selectionStart);
    setTagHelp({
      text,
      top: coords.top - 4,
      left: Math.max(0, Math.min(coords.left, el.clientWidth - TAG_HELP_WIDTH)),
    });
  };

  const acceptSuggestion = (start: number, picked: TagSuggestion) => {
    const el = textRef.current;
    if (!el || !item) return;
    const insert = picked.insert;
    const caret = el.selectionStart;
    const text = el.value.slice(0, start) + insert + el.value.slice(caret);
    setSuggest(null);
    changeText(text);
    // Restore the caret after React re-renders the textarea.
    requestAnimationFrame(() => {
      el.focus();
      const end = start + insert.length;
      el.setSelectionRange(end, end);
    });
  };

  const applyWrap = (open: string, close: string) => {
    const el = textRef.current;
    if (!el || !item) return;
    sessionRef.current += 1;
    const display = toDisplayText(item.text, showTags);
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
    if (e.nativeEvent.isComposing) return;
    const plain = !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey;
    if (suggest && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const count = suggest.items.length;
      const step = e.key === "ArrowDown" ? 1 : count - 1;
      setSuggest({ ...suggest, index: (suggest.index + step) % count });
      return;
    }
    if (suggest && plain && (e.key === "Tab" || e.key === "Enter")) {
      e.preventDefault();
      acceptSuggestion(suggest.start, suggest.items[suggest.index]);
      return;
    }
    if (suggest && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setSuggest(null);
      return;
    }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onStepSelection(1);
    } else if (e.key === "Enter" && e.shiftKey && !e.altKey && item) {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const text =
        el.value.slice(0, start) +
        softBreakTag +
        el.value.slice(el.selectionEnd);
      changeText(text);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(
          start + softBreakTag.length,
          start + softBreakTag.length,
        );
      });
    } else if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.altKey &&
      !e.ctrlKey &&
      !e.metaKey
    ) {
      e.preventDefault();
      if (item) onInsertFollowing();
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
  }: (typeof LINE_NUMBER_FIELDS)[number]) => (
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
            {renderNumberField(LINE_NUMBER_FIELDS[0])}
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
            {LINE_NUMBER_FIELDS.slice(1).map(renderNumberField)}
          </Group>
        )}
        <div className="subtitle-text-field">
          <div style={{ position: "relative" }}>
            <HighlightedTextarea
              textareaRef={textRef}
              highlightAss={highlightTags}
              karaokeTemplate={isKaraokeTemplateEffect(item?.effect ?? "")}
              autosize
              spellCheck={spellCheck}
              minRows={3}
              maxRows={3}
              disabled={!item}
              placeholder="Select a subtitle to edit its text and timing."
              value={toDisplayText(item?.text ?? "", showTags)}
              onFocus={(event) => {
                sessionRef.current += 1;
                updateAssist(event.currentTarget);
              }}
              onBlur={() => {
                setTagHelp(null);
                setSuggest(null);
              }}
              onSelect={(event) => updateAssist(event.currentTarget)}
              onChange={(e) => {
                changeText(e.currentTarget.value);
                updateAssist(e.currentTarget);
              }}
              onKeyDown={onTextKeyDown}
            />
            {suggest && (
              <TagSuggestionList
                items={suggest.items}
                activeIndex={suggest.index}
                onHover={(index) =>
                  setSuggest((current) =>
                    current ? { ...current, index } : current,
                  )
                }
                onPick={(index) =>
                  acceptSuggestion(suggest.start, suggest.items[index])
                }
                style={{ top: suggest.top, left: suggest.left }}
              />
            )}
            {helpEnabled && tagHelp && !suggest && (
              <div
                className="tag-help-tooltip glass-bar"
                role="status"
                style={{
                  top: tagHelp.top,
                  left: tagHelp.left,
                  maxWidth: TAG_HELP_WIDTH,
                }}
              >
                {tagHelp.text}
              </div>
            )}
          </div>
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
        {item &&
          lineLengthWarning > 0 &&
          longestLineLength(item.text) > lineLengthWarning && (
            <Text size="xs" c="orange" role="status">
              Line exceeds {lineLengthWarning} characters
            </Text>
          )}
      </Stack>
    </Stack>
  );
};
