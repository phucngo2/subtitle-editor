import { ActionIcon, Menu } from "@mantine/core";
import { useAtom } from "jotai";
import { Check, MonitorCog } from "lucide-react";
import { videoAspectAtom, videoZoomAtom } from "@/modules/media/state/media";
import {
  VIDEO_ASPECT_OPTIONS,
  VIDEO_ZOOM_OPTIONS,
} from "@/modules/media/config/media";

const checkIcon = (active: boolean) =>
  active ? (
    <Check size={16} aria-hidden="true" />
  ) : (
    <span style={{ width: 16 }} />
  );

/** Video zoom and display aspect ratio, like Aegisub's Video menu. */
export const VideoOptionsMenu = () => {
  const [zoom, setZoom] = useAtom(videoZoomAtom);
  const [aspect, setAspect] = useAtom(videoAspectAtom);

  return (
    <Menu position="top-end" withinPortal closeOnItemClick>
      <Menu.Target>
        <ActionIcon
          variant="default"
          aria-label="Video options"
          title="Video zoom and aspect ratio"
        >
          <MonitorCog size={18} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Zoom</Menu.Label>
        {VIDEO_ZOOM_OPTIONS.map((value) => (
          <Menu.Item
            key={value}
            leftSection={checkIcon(zoom === value)}
            onClick={() => setZoom(value)}
          >
            {value === 1 ? "Fit (100%)" : `${value * 100}%`}
          </Menu.Item>
        ))}
        <Menu.Divider />
        <Menu.Label>Aspect ratio</Menu.Label>
        {VIDEO_ASPECT_OPTIONS.map((option) => (
          <Menu.Item
            key={option.label}
            leftSection={checkIcon(aspect === option.value)}
            onClick={() => setAspect(option.value)}
          >
            {option.label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
};
