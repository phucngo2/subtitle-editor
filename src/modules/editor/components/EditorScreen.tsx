import { ScrollArea, Stack } from "@mantine/core";
import { useAtomValue } from "jotai";
import { useRef, useState } from "react";
import { showToolbarAtom, toolbarItemsAtom } from "@/state/layout";
import { EditorToolbar } from "./EditorToolbar";
import { MediaPlayerGroup } from "@/modules/media/components/MediaPlayerGroup";
import { SubtitleListGroup } from "./SubtitleListGroup";
import { TextEditorGroup } from "./TextEditorGroup";
import { TimelineGroup } from "@/modules/timeline/components/TimelineGroup";
import { useEditorShortcuts } from "@/modules/editor/hooks/useEditorShortcuts";
import { usePlayheadSelection } from "@/modules/editor/hooks/usePlayheadSelection";
import { useKaraokeTap } from "@/modules/karaoke/hooks/useKaraokeTap";
import { useMediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import { useSubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import { useTimeline } from "@/modules/timeline/hooks/useTimeline";

const MIN_VIDEO_PERCENT = 20;
const MAX_VIDEO_PERCENT = 80;
// The timeline and subtitle panel need this much width to keep their fields on one row.
const MIN_SIDE_PANEL_PX = 420;
const clampVideoPercent = (value: number): number =>
  Math.min(MAX_VIDEO_PERCENT, Math.max(MIN_VIDEO_PERCENT, Math.round(value)));

/**
 * Editor screen layout. Logic lives in `../hooks/`, and each UI area is a group component:
 * Toolbar, Media Player, Timeline Waveform, Text Editor and Subtitle List.
 */
export const EditorScreen = () => {
  const media = useMediaPlayback();
  const editing = useSubtitleEditing({
    playSubtitle: media.playSubtitle,
    playFrom: media.playFrom,
  });
  const timeline = useTimeline({
    events: editing.events,
    mediaUrl: media.mediaUrl,
    mediaDurationMs: media.mediaDurationMs,
  });
  const tap = useKaraokeTap(media, editing);
  const toolbarOn = useAtomValue(showToolbarAtom);
  const toolbarItems = useAtomValue(toolbarItemsAtom);
  // With every item turned off, an empty bar would only take up space.
  const showToolbar = toolbarOn && toolbarItems.length > 0;
  useEditorShortcuts({ media, editing, timeline, tap });
  usePlayheadSelection();

  // Share of the row given to the video; the rest goes to the timeline and subtitle panel.
  const [videoPercent, setVideoPercent] = useState(50);
  const layoutRef = useRef<HTMLDivElement>(null);

  return (
    <Stack className="screen editor-screen" px="md" py="md">
      {showToolbar && (
        <EditorToolbar media={media} editing={editing} timeline={timeline} />
      )}

      <ScrollArea
        className="editor-scroll"
        type="auto"
        styles={{
          // Let the grid fill the viewport height so the list row can stretch.
          content: {
            display: "flex",
            flexDirection: "column",
            minHeight: "100%",
          },
        }}
      >
        <div
          ref={layoutRef}
          className="editor-layout"
          style={{
            gridTemplateColumns: `min(calc((100% - 12px) * ${videoPercent} / 100), calc(100% - 12px - ${MIN_SIDE_PANEL_PX}px)) 12px minmax(0, 1fr)`,
          }}
        >
          <MediaPlayerGroup media={media} editing={editing} />

          <div
            className="editor-layout-splitter"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize video area"
            aria-valuemin={MIN_VIDEO_PERCENT}
            aria-valuemax={MAX_VIDEO_PERCENT}
            aria-valuenow={videoPercent}
            tabIndex={0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const rect = layoutRef.current?.getBoundingClientRect();
              if (!rect || rect.width === 0) return;
              setVideoPercent(
                clampVideoPercent(((e.clientX - rect.left) / rect.width) * 100),
              );
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft")
                setVideoPercent((p) => clampVideoPercent(p - 2));
              if (e.key === "ArrowRight")
                setVideoPercent((p) => clampVideoPercent(p + 2));
            }}
          />

          <TimelineGroup
            media={media}
            editing={editing}
            timeline={timeline}
            tap={tap}
          />
          <TextEditorGroup editing={editing} />
          <SubtitleListGroup editing={editing} />
        </div>
      </ScrollArea>
    </Stack>
  );
};
