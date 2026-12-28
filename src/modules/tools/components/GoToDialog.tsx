import {
  Button,
  Checkbox,
  NumberInput,
  SegmentedControl,
  Text,
  TextInput,
} from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { getPlayheadMs } from "@/modules/timeline/state/playhead";
import { scriptAtom } from "@/modules/ass/state/script";
import {
  dialogAtom,
  mediaRequestAtom,
  revealAtom,
  selectedIdsAtom,
} from "@/state/ui";
import { formatAssTimeMs } from "@/modules/ass/utils/ass";
import { plainSubtitleText } from "@/modules/subtitles/utils/subtitles";
import { parseTimeInput } from "@/modules/timeline/utils/timeline";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

type Mode = "line" | "time";

/** Jumps to a line number or a time. Lines are selected and the playhead moves to their start. */
export const GoToDialog = () => {
  const { events } = useAtomValue(scriptAtom);
  const setDialog = useSetAtom(dialogAtom);
  const setSelectedIds = useSetAtom(selectedIdsAtom);
  const setReveal = useSetAtom(revealAtom);
  const setMediaRequest = useSetAtom(mediaRequestAtom);
  const [mode, setMode] = useState<Mode>("line");
  const [line, setLine] = useState<number | string>("");
  const [time, setTime] = useState(() => formatAssTimeMs(getPlayheadMs()));
  const [selectAtTime, setSelectAtTime] = useState(true);

  const lineIndex = typeof line === "number" ? line - 1 : -1;
  const target = events[lineIndex] ?? null;
  const timeMs = parseTimeInput(time);
  const lineAtTime =
    timeMs === null
      ? null
      : (events.find(
          (event) =>
            !event.comment && event.start <= timeMs && timeMs < event.end,
        ) ?? null);
  const canGo = mode === "line" ? target !== null : timeMs !== null;

  const focusLine = (id: string) => {
    setSelectedIds([id]);
    setReveal({ id });
  };

  const go = () => {
    if (mode === "line") {
      if (!target) return;
      focusLine(target.id);
      setMediaRequest({ kind: "seek", ms: target.start });
    } else {
      if (timeMs === null) return;
      setMediaRequest({ kind: "seek", ms: timeMs });
      if (selectAtTime && lineAtTime) focusLine(lineAtTime.id);
    }
    setDialog(null);
  };

  const preview = (item: (typeof events)[number] | null) =>
    item ? (
      <Text size="sm" c="dimmed" lineClamp={2}>
        {formatAssTimeMs(item.start)} – {formatAssTimeMs(item.end)}:{" "}
        {plainSubtitleText(item.text) || "(empty)"}
      </Text>
    ) : null;

  return (
    <DialogLayout>
      <DialogContent>
        <SegmentedControl
          aria-label="Go to"
          fullWidth
          value={mode}
          onChange={(value) => setMode(value as Mode)}
          data={[
            { value: "line", label: "Line" },
            { value: "time", label: "Time" },
          ]}
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          {mode === "line" ? (
            <NumberInput
              label="Line number"
              description={`1 to ${events.length.toLocaleString()}`}
              min={1}
              max={Math.max(1, events.length)}
              allowDecimal={false}
              allowNegative={false}
              disabled={events.length === 0}
              value={line}
              onChange={setLine}
              error={
                line !== "" && !target
                  ? "There is no line with this number."
                  : null
              }
              data-autofocus
            />
          ) : (
            <TextInput
              label="Time"
              description="H:MM:SS.cc, MM:SS or seconds"
              value={time}
              onChange={(e) => setTime(e.currentTarget.value)}
              error={
                timeMs === null ? "Enter a time such as 0:01:23.45." : null
              }
              data-autofocus
            />
          )}
        </form>
        {mode === "line" ? (
          preview(target)
        ) : (
          <>
            <Checkbox
              label="Select the line at this time"
              checked={selectAtTime}
              onChange={(e) => setSelectAtTime(e.currentTarget.checked)}
            />
            {selectAtTime && preview(lineAtTime)}
          </>
        )}
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button onClick={go} disabled={!canGo}>
          Go
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
