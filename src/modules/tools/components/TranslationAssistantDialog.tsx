import {
  Button,
  Checkbox,
  Group,
  Progress,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { ChevronLeft, ChevronRight, CopyPlus, Play } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { editScriptAtom, scriptAtom } from "@/modules/ass/state/script";
import { autoPlayOnCommitAtom } from "@/modules/timeline/state/timelineDisplay";
import {
  dialogAtom,
  mediaRequestAtom,
  revealAtom,
  selectedIdsAtom,
} from "@/state/ui";
import { notify } from "@/helpers/notify";
import {
  assTextToDisplay,
  plainSubtitleText,
  replaceVisibleText,
  updateEvent,
} from "@/modules/subtitles/utils/subtitles";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

/**
 * Aegisub's translation assistant: shows each line's original text, takes the translation, and
 * replaces the line's text on commit while keeping its leading override tags. Comment lines are skipped.
 */
export const TranslationAssistantDialog = () => {
  const { events } = useAtomValue(scriptAtom);
  const editScript = useSetAtom(editScriptAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedIdsAtom);
  const setReveal = useSetAtom(revealAtom);
  const setDialog = useSetAtom(dialogAtom);
  const setMediaRequest = useSetAtom(mediaRequestAtom);
  const [autoPlay, setAutoPlay] = useAtom(autoPlayOnCommitAtom);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const translatable = events.filter((event) => !event.comment);
  // Starts at the active line, or the first line when nothing usable is selected.
  const [currentId, setCurrentId] = useState<string | null>(() => {
    const active = selectedIds[selectedIds.length - 1];
    return (
      translatable.find((event) => event.id === active)?.id ??
      translatable[0]?.id ??
      null
    );
  });
  const [translation, setTranslation] = useState("");

  const index = translatable.findIndex((event) => event.id === currentId);
  const current = index === -1 ? null : translatable[index];

  const play = (item: { start: number; end: number }) =>
    setMediaRequest({ kind: "play", start: item.start, end: item.end });

  const moveTo = (nextIndex: number) => {
    const next = translatable[nextIndex];
    if (!next) return false;
    setCurrentId(next.id);
    setTranslation("");
    setSelectedIds([next.id]);
    setReveal({ id: next.id });
    if (autoPlay) play(next);
    inputRef.current?.focus();
    return true;
  };

  const commit = () => {
    if (!current) return;
    const text = translation.trim();
    if (text) {
      editScript((s) => ({
        ...s,
        events: updateEvent(s.events, current.id, {
          text: replaceVisibleText(current.text, text),
        }),
      }));
    }
    if (!moveTo(index + 1)) {
      notify("Reached the last line.");
      setDialog(null);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter commits like Aegisub; Shift+Enter adds a line break.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      commit();
    }
  };

  if (!current) {
    return (
      <DialogLayout>
        <DialogContent>
          <Text size="sm" c="dimmed">
            There are no lines to translate. Comment lines are skipped.
          </Text>
        </DialogContent>
        <DialogFooter>
          <Button variant="default" onClick={() => setDialog(null)}>
            Close
          </Button>
        </DialogFooter>
      </DialogLayout>
    );
  }

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap={4}>
          <Group justify="space-between">
            <Text size="sm" fw={500}>
              Line {index + 1} of {translatable.length}
            </Text>
            <Text size="sm" c="dimmed">
              {current.style}
              {current.name ? ` · ${current.name}` : ""}
            </Text>
          </Group>
          <Progress
            value={((index + 1) / translatable.length) * 100}
            size="sm"
            aria-label="Translation progress"
          />
        </Stack>
        <Textarea
          label="Original"
          readOnly
          autosize
          minRows={2}
          maxRows={6}
          value={assTextToDisplay(current.text)}
        />
        <Textarea
          ref={inputRef}
          label="Translation"
          description="Enter commits and moves to the next line. Shift+Enter adds a line break. Leave empty to keep the original."
          placeholder={plainSubtitleText(current.text)}
          autosize
          minRows={2}
          maxRows={6}
          value={translation}
          onChange={(e) => setTranslation(e.currentTarget.value)}
          onKeyDown={onKeyDown}
          data-autofocus
        />
        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<Play size={16} aria-hidden="true" />}
            onClick={() => play(current)}
          >
            Play line
          </Button>
          <Button
            variant="default"
            leftSection={<CopyPlus size={16} aria-hidden="true" />}
            onClick={() => {
              setTranslation(plainSubtitleText(current.text));
              inputRef.current?.focus();
            }}
          >
            Insert original
          </Button>
        </Group>
        <Checkbox
          label="Play each line when moving to it"
          checked={autoPlay}
          onChange={(e) => setAutoPlay(e.currentTarget.checked)}
        />
      </DialogContent>
      <DialogFooter justify="space-between">
        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<ChevronLeft size={16} aria-hidden="true" />}
            disabled={index === 0}
            onClick={() => moveTo(index - 1)}
          >
            Previous
          </Button>
          <Button
            variant="default"
            rightSection={<ChevronRight size={16} aria-hidden="true" />}
            disabled={index === translatable.length - 1}
            onClick={() => moveTo(index + 1)}
          >
            Skip
          </Button>
        </Group>
        <Group gap="xs">
          <Button variant="default" onClick={() => setDialog(null)}>
            Close
          </Button>
          <Button onClick={commit}>Commit</Button>
        </Group>
      </DialogFooter>
    </DialogLayout>
  );
};
