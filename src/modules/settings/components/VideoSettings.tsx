import { Select, Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { VIDEO_ZOOM_OPTIONS } from "@/modules/media/config/media";
import {
  defaultVideoZoomAtom,
  resolutionMismatchAtom,
  seekSelectedLineAtom,
} from "@/modules/settings/state/preferences";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

export const VideoSettings = () => {
  const [zoom, setZoom] = useAtom(defaultVideoZoomAtom);
  const [seek, setSeek] = useAtom(seekSelectedLineAtom);
  const [mismatch, setMismatch] = useAtom(resolutionMismatchAtom);
  return (
    <Stack gap="md">
      <SettingsCard title="Video playback">
        <SettingsGroup
          title="Seek to selected line"
          description="Move the playhead to the selected subtitle when selection changes."
          action={
            <Switch
              aria-label="Seek to selected line"
              checked={seek}
              onChange={(event) => setSeek(event.currentTarget.checked)}
            />
          }
        />
        <Select
          label="Default video zoom"
          description="Applied when a video or audio file is opened; manual zoom remains available."
          value={String(zoom)}
          onChange={(value) => {
            const next = Number(value);
            if (
              value !== null &&
              VIDEO_ZOOM_OPTIONS.some((option) => option === next)
            )
              setZoom(next);
          }}
          data={VIDEO_ZOOM_OPTIONS.map((value) => ({
            value: String(value),
            label: value === 1 ? "Fit (100%)" : `${value * 100}%`,
          }))}
          allowDeselect={false}
        />
        <Select
          label="Script and video resolution mismatch"
          description="Resampling stretches supported coordinates, sizes and margins to the video resolution. Some tags or drawings may need manual adjustment. It can be undone."
          value={mismatch}
          onChange={(value) => {
            if (value === "leave" || value === "ask" || value === "resample")
              setMismatch(value);
          }}
          data={[
            { value: "leave", label: "Leave unchanged" },
            { value: "ask", label: "Ask" },
            { value: "resample", label: "Automatically resample" },
          ]}
          allowDeselect={false}
        />
      </SettingsCard>
    </Stack>
  );
};
