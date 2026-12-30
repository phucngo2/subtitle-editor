import {
  Badge,
  Button,
  Checkbox,
  Group,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useMemo, useState } from "react";
import { editScriptAtom, scriptAtom } from "@/modules/ass/state/script";
import { useHotkeyLabels } from "@/modules/hotkeys/hooks/useHotkeyLabels";
import { hotkeyBindingsAtom } from "@/modules/hotkeys/state/hotkeys";
import { eventToBinding } from "@/modules/hotkeys/utils/hotkeys";
import type { HotkeyId } from "@/modules/hotkeys/config/hotkeys";
import { updateEvent } from "@/modules/subtitles/utils/subtitles";
import { kanjiInterpolationAtom } from "@/modules/settings/state/preferences";
import { dialogAtom, revealAtom, selectedIdsAtom } from "@/state/ui";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import {
  acceptGroup,
  adjustHighlight,
  applyKanji,
  canAcceptGroup,
  createKanjiState,
  groupTexts,
  kanjiProgress,
  linesForStyle,
  sourceSyllables,
  suggestHighlight,
  undoGroup,
  type KanjiState,
} from "@/modules/karaoke/utils/kanjiTimer";
import type { SubtitleItem } from "@/modules/ass/utils/types";

/** A destination line accepted in this session. It is written to the script on Close or Stop. */
type PendingLine = { id: string; text: string };

/** A running timing session. Lines are paired by their position within each style's lines. */
type Session = {
  srcIds: string[];
  dstIds: string[];
  srcIndex: number;
  dstIndex: number;
  pending: PendingLine[];
  /** Null once the session has run out of pairable lines. */
  state: KanjiState | null;
};

const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const defaultStyles = (
  styleNames: string[],
  selectedStyle: string | undefined,
) => {
  const src =
    selectedStyle && styleNames.includes(selectedStyle)
      ? selectedStyle
      : (styleNames[0] ?? null);
  const dst = styleNames.find((name) => name !== src) ?? src;
  return { src, dst };
};

/**
 * Times destination lines (kanji) from source lines (kana) using Aegisub's Kanji Timer workflow.
 * Pick a source style and a destination style, then Start. Highlighted source syllables and destination
 * characters link on Enter. Accept Line saves the destination line once every syllable is used. Lines
 * are written to the script on Close or Stop. Skip buttons advance one side only.
 */
export const KanjiTimerDialog = () => {
  const script = useAtomValue(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const bindings = useAtomValue(hotkeyBindingsAtom);
  const hotkey = useHotkeyLabels();
  const editScript = useSetAtom(editScriptAtom);
  const setReveal = useSetAtom(revealAtom);
  const setDialog = useSetAtom(dialogAtom);

  const styleNames = useMemo(
    () => script.styles.map((style) => style.Name).filter((name) => !!name),
    [script.styles],
  );
  const byId = useMemo(
    () => new Map<string, SubtitleItem>(script.events.map((e) => [e.id, e])),
    [script.events],
  );

  const [chosen, setChosen] = useState(() =>
    defaultStyles(
      styleNames,
      script.events.find((event) => selectedIds.includes(event.id))?.style,
    ),
  );
  const [session, setSession] = useState<Session | null>(null);

  const [interpolate, setInterpolate] = useAtom(kanjiInterpolationAtom);
  const [showHelp, setShowHelp] = useState(false);
  const helpRows: [string, string][] = [
    ["Link", hotkey("kanji.accept")],
    ["Unlink", hotkey("kanji.undo")],
    ["Source longer", hotkey("kanji.srcLonger")],
    ["Source shorter", hotkey("kanji.srcShorter")],
    ["Destination longer", hotkey("kanji.destLonger")],
    ["Destination shorter", hotkey("kanji.destShorter")],
  ];

  const pairState = (srcId?: string, dstId?: string) => {
    const src = srcId ? byId.get(srcId) : undefined;
    const dst = dstId ? byId.get(dstId) : undefined;
    if (!src || !dst) return null;
    return createKanjiState(
      sourceSyllables(src.text, src.end - src.start),
      dst.text,
    );
  };

  /** Loads the line pair at the given indexes, with Aegisub's interpolation suggestion when enabled. */
  const loadPair = (
    base: Session,
    srcIndex: number,
    dstIndex: number,
    pending: PendingLine[],
  ): Session => {
    const state = pairState(base.srcIds[srcIndex], base.dstIds[dstIndex]);
    return {
      ...base,
      srcIndex,
      dstIndex,
      pending,
      state: state && interpolate ? suggestHighlight(state) : state,
    };
  };

  const goTo = (next: Session) => {
    setSession(next);
    if (next.state) setReveal({ id: next.dstIds[next.dstIndex] });
  };

  const start = () => {
    const srcIds = linesForStyle(script.events, chosen.src ?? "").map(
      (e) => e.id,
    );
    const dstIds = linesForStyle(script.events, chosen.dst ?? "").map(
      (e) => e.id,
    );
    goTo(
      loadPair(
        { srcIds, dstIds, srcIndex: 0, dstIndex: 0, pending: [], state: null },
        0,
        0,
        [],
      ),
    );
  };

  /** Writes accepted lines to the script in one edit. Lines are saved on Close or Stop, as in Aegisub. */
  const savePending = (pending: PendingLine[]) => {
    if (pending.length === 0) return;
    editScript((s) => ({
      ...s,
      events: pending.reduce(
        (events, line) => updateEvent(events, line.id, { text: line.text }),
        s.events,
      ),
    }));
  };

  const update = (state: KanjiState) => {
    if (!session?.state) return;
    setSession({ ...session, state });
  };

  /** Links the highlighted source and destination, then suggests the next highlight. */
  const link = () => {
    if (!session?.state || !canAcceptGroup(session.state)) return;
    const linked = acceptGroup(session.state);
    update(interpolate ? suggestHighlight(linked) : linked);
  };

  /** Accepts the line once every source syllable is used and writes it on Close or Stop. */
  const acceptLine = () => {
    if (!session?.state || kanjiProgress(session.state).srcRemaining > 0)
      return;
    const line = {
      id: session.dstIds[session.dstIndex],
      text: applyKanji(session.state),
    };
    goTo(
      loadPair(session, session.srcIndex + 1, session.dstIndex + 1, [
        ...session.pending,
        line,
      ]),
    );
  };

  /** Enter links the highlight, or accepts the line when both sides are fully used. */
  const enter = () => {
    if (!session?.state) return;
    const { srcRemaining, dstRemaining } = kanjiProgress(session.state);
    if (srcRemaining === 0 && dstRemaining === 0) acceptLine();
    else link();
  };

  /** Unlinks the last group. Like Aegisub, this does not suggest a new highlight. */
  const undo = () => {
    if (!session?.state) return;
    setSession({ ...session, state: undoGroup(session.state) });
  };

  const adjust = (target: "source" | "destination", delta: 1 | -1) => {
    if (!session?.state) return;
    setSession({
      ...session,
      state: adjustHighlight(session.state, target, delta),
    });
  };

  const skip = (target: "source" | "destination") => {
    if (!session) return;
    if (target === "source")
      goTo(
        loadPair(
          session,
          session.srcIndex + 1,
          session.dstIndex,
          session.pending,
        ),
      );
    else
      goTo(
        loadPair(
          session,
          session.srcIndex,
          session.dstIndex + 1,
          session.pending,
        ),
      );
  };

  /** Returns to the previous source and destination lines and drops the last accepted line. */
  const goBack = () => {
    if (!session || session.srcIndex === 0 || session.dstIndex === 0) return;
    goTo(
      loadPair(
        session,
        session.srcIndex - 1,
        session.dstIndex - 1,
        session.pending.slice(0, -1),
      ),
    );
  };

  useEffect(() => {
    const actionFor = (binding: string): HotkeyId | undefined =>
      (Object.keys(bindings) as HotkeyId[]).find(
        (id) => id.startsWith("kanji.") && bindings[id].includes(binding),
      );

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (!session?.state) return;
      const binding = eventToBinding(event);
      if (!binding) return;
      const id = actionFor(binding);
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      switch (id) {
        case "kanji.accept":
          enter();
          break;
        case "kanji.undo":
          undo();
          break;
        case "kanji.destShorter":
          adjust("destination", -1);
          break;
        case "kanji.destLonger":
          adjust("destination", 1);
          break;
        case "kanji.srcLonger":
          adjust("source", 1);
          break;
        case "kanji.srcShorter":
          adjust("source", -1);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [bindings, session, byId, editScript, setReveal, interpolate]);

  const close = (
    <Button
      variant="default"
      onClick={() => {
        savePending(session?.pending ?? []);
        setDialog(null);
      }}
    >
      Close
    </Button>
  );

  if (!session) {
    const canStart =
      !!chosen.src &&
      !!chosen.dst &&
      chosen.src !== chosen.dst &&
      linesForStyle(script.events, chosen.src).length > 0 &&
      linesForStyle(script.events, chosen.dst).length > 0;
    return (
      <DialogLayout>
        <DialogContent>
          {styleNames.length === 0 ? (
            <Text c="dimmed" size="sm">
              Add a style before using the Kanji Timer.
            </Text>
          ) : (
            <>
              <Select
                label="Source style (timing)"
                aria-label="Source style"
                data={styleNames}
                value={chosen.src}
                allowDeselect={false}
                onChange={(value) =>
                  value && setChosen((c) => ({ ...c, src: value }))
                }
              />
              <Select
                label="Destination style (timed)"
                aria-label="Destination style"
                data={styleNames}
                value={chosen.dst}
                allowDeselect={false}
                onChange={(value) =>
                  value && setChosen((c) => ({ ...c, dst: value }))
                }
              />
              {chosen.src === chosen.dst && (
                <Text size="xs" c="dimmed">
                  Pick two different styles.
                </Text>
              )}
            </>
          )}
        </DialogContent>
        <DialogFooter>
          {close}
          <Button onClick={start} disabled={!canStart}>
            Start
          </Button>
        </DialogFooter>
      </DialogLayout>
    );
  }

  const stop = () => {
    savePending(session.pending);
    setSession(null);
  };

  if (!session.state) {
    return (
      <DialogLayout>
        <DialogContent>
          <Text size="sm">
            Finished. Every destination line in the chosen style has been timed,
            or the source lines ran out.
          </Text>
        </DialogContent>
        <DialogFooter>
          <Button variant="default" onClick={stop}>
            Stop
          </Button>
          {close}
        </DialogFooter>
      </DialogLayout>
    );
  }

  const { state } = session;
  const progress = kanjiProgress(state);
  const groups = groupTexts(state);
  const highlightSrcStart = progress.srcUsed;
  const highlightSrcEnd = progress.srcUsed + state.srcLen;
  const doneUnits = progress.dstDone;
  const highlightEnd = doneUnits + state.dstLen;
  let unitIndex = 0;

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap={4}>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">
            Source (timing)
          </Text>
          <Text size="sm" style={panelStyle}>
            {state.source.map((syllable, i) => (
              <span
                key={i}
                style={{
                  color:
                    i >= highlightSrcStart && i < highlightSrcEnd
                      ? "var(--mantine-color-white)"
                      : undefined,
                  background:
                    i >= highlightSrcStart && i < highlightSrcEnd
                      ? "var(--mantine-primary-color-filled)"
                      : undefined,
                  opacity: i < highlightSrcStart ? 0.4 : 1,
                  borderRadius: "var(--mantine-radius-xs)",
                }}
              >
                {syllable.text}
              </span>
            ))}
          </Text>
        </Stack>
        <Stack gap={4}>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">
            Destination (timed)
          </Text>
          <Text size="sm" style={panelStyle}>
            {state.tokens.map((token, i) => {
              if (token.unit === null) return null;
              const index = unitIndex;
              unitIndex += 1;
              const inGroup = index >= doneUnits && index < highlightEnd;
              return (
                <span
                  key={i}
                  style={{
                    background: inGroup
                      ? "var(--mantine-primary-color-filled)"
                      : undefined,
                    color: inGroup
                      ? "var(--mantine-color-white)"
                      : index < doneUnits
                        ? "var(--mantine-color-teal-6)"
                        : undefined,
                    borderRadius: "var(--mantine-radius-xs)",
                  }}
                >
                  {token.unit}
                </span>
              );
            })}
          </Text>
        </Stack>
        <Text size="xs" c="dimmed">
          Line {session.dstIndex + 1} of {session.dstIds.length} ·{" "}
          {progress.dstDone} / {state.unitCount} characters timed ·{" "}
          {progress.srcUsed} / {state.source.length} syllables used
        </Text>
        <Group gap="xs" wrap="wrap">
          <Button size="xs" variant="default" onClick={() => skip("source")}>
            Skip source line
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={() => skip("destination")}
          >
            Skip destination line
          </Button>
          <Button size="xs" variant="default" onClick={goBack}>
            Go back a line
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={() => adjust("source", 1)}
          >
            Source longer
            <span className="tooltip-shortcut">
              {hotkey("kanji.srcLonger")}
            </span>
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={() => adjust("source", -1)}
          >
            Source shorter
            <span className="tooltip-shortcut">
              {hotkey("kanji.srcShorter")}
            </span>
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={() => adjust("destination", -1)}
          >
            Destination shorter
            <span className="tooltip-shortcut">
              {hotkey("kanji.destShorter")}
            </span>
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={() => adjust("destination", 1)}
          >
            Destination longer
            <span className="tooltip-shortcut">
              {hotkey("kanji.destLonger")}
            </span>
          </Button>
          <Button
            size="xs"
            variant="default"
            onClick={undo}
            disabled={state.groups.length === 0}
          >
            Unlink
            <span className="tooltip-shortcut">{hotkey("kanji.undo")}</span>
          </Button>
          <Button size="xs" onClick={link} disabled={!canAcceptGroup(state)}>
            Link
            <span className="tooltip-shortcut">{hotkey("kanji.accept")}</span>
          </Button>
          <Button
            size="xs"
            onClick={acceptLine}
            disabled={progress.srcRemaining > 0}
          >
            Accept line
          </Button>
        </Group>
        <Checkbox
          size="xs"
          label="Attempt to interpolate kanji"
          checked={interpolate}
          onChange={(event) => setInterpolate(event.currentTarget.checked)}
        />
        <Stack gap={4}>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">
            Groups
          </Text>
          {groups.length === 0 ? (
            <Text size="xs" c="dimmed">
              No groups yet
            </Text>
          ) : (
            <Group gap={4} wrap="wrap">
              {groups.map((group, i) => (
                <Badge key={i} variant="light" size="sm">
                  {group.source} → {group.destination}
                </Badge>
              ))}
            </Group>
          )}
        </Stack>
        <Group justify="space-between" align="center">
          <Button
            size="xs"
            variant="subtle"
            onClick={() => setShowHelp((v) => !v)}
          >
            {showHelp ? "Hide help" : "Help"}
          </Button>
        </Group>
        {showHelp && (
          <Stack gap={2} style={panelStyle}>
            {helpRows.map(([label, keys]) => (
              <Group key={label} justify="space-between" wrap="nowrap">
                <Text size="xs">{label}</Text>
                <Text size="xs" c="dimmed">
                  {keys}
                </Text>
              </Group>
            ))}
          </Stack>
        )}
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={stop}>
          Stop
        </Button>
        {close}
      </DialogFooter>
    </DialogLayout>
  );
};

const panelStyle = {
  padding: "var(--mantine-spacing-xs) var(--mantine-spacing-sm)",
  borderRadius: "var(--mantine-radius-md)",
  background: "var(--mantine-color-default)",
  border: "1px solid var(--mantine-color-default-border)",
  whiteSpace: "pre-wrap",
} as const;
