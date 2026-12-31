import { ActionIcon, Group, Select, Slider, Text } from "@mantine/core";
import { useAtom, useAtomValue } from "jotai";
import {
  Crosshair,
  FastForward,
  ListPlus,
  ListVideo,
  Move,
  Pause,
  Play,
  Repeat,
  SkipForward,
  SquarePlay,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import { useHotkeyLabels } from "@/modules/hotkeys/hooks/useHotkeyLabels";
import { usePlayheadMs } from "@/modules/timeline/state/playhead";
import { typesettingModeAtom } from "@/modules/typesetting/state/typesetting";
import {
  defaultMutedAtom,
  defaultVolumeAtom,
  loopSelectionAtom,
  playheadSelectionAtom,
} from "@/modules/settings/state/preferences";
import { formatAssTimeMs } from "@/modules/ass/utils/ass";
import { VideoOptionsMenu } from "./VideoOptionsMenu";
import { Hint } from "@/components/Hint";
import { PLAYBACK_RATES } from "@/modules/media/config/media";

type MediaControlsProps = {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** The attached audio track, if any. While it is set, the video stays muted and the track carries the sound. */
  audioRef: RefObject<HTMLAudioElement | null>;
  audioSource: string | null;
  /** Object URL of the loaded media; a new value means a new file was loaded. */
  source: string;
  durationMs: number;
  canPlayCurrent: boolean;
  canPlayNext: boolean;
  canPlaySelection: boolean;
  onSeek: (ms: number) => void;
  onTogglePlay: () => void;
  onStepFrame: (direction: 1 | -1) => void;
  onPlayCurrent: () => void;
  onPlayNext: () => void;
  onPlaySelection: () => void;
  onPlaySelectionToEnd: () => void;
  onInsertHere: () => void;
};

export const MediaControls = ({
  videoRef,
  audioRef,
  audioSource,
  source,
  durationMs,
  canPlayCurrent,
  canPlayNext,
  canPlaySelection,
  onSeek,
  onTogglePlay,
  onStepFrame,
  onPlayCurrent,
  onPlayNext,
  onPlaySelection,
  onPlaySelectionToEnd,
  onInsertHere,
}: MediaControlsProps) => {
  const currentMs = usePlayheadMs();
  const [playing, setPlaying] = useState(false);
  // The settings only seed the player on mount; changes made here stay local.
  const defaultVolume = useAtomValue(defaultVolumeAtom);
  const defaultMuted = useAtomValue(defaultMutedAtom);
  const [volume, setVolume] = useState(defaultVolume / 100);
  const [muted, setMuted] = useState(defaultMuted);
  const [rate, setRate] = useState(1);
  // The seek slider shows the drag position until release, so the thumb follows the pointer.
  const [scrubMs, setScrubMs] = useState<number | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    setPlaying(!video.paused);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, [videoRef, source]);

  // A new source resets playbackRate, so the chosen values are applied again after each load.
  // With an attached track, the track carries the sound and the video is kept silent.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const audio = audioRef.current;
    const apply = () => {
      video.volume = volume;
      video.muted = muted || audioSource !== null;
      video.playbackRate = rate;
      if (audio) {
        audio.volume = volume;
        audio.muted = muted;
        audio.playbackRate = rate;
      }
    };
    apply();
    video.addEventListener("loadedmetadata", apply);
    audio?.addEventListener("loadedmetadata", apply);
    return () => {
      video.removeEventListener("loadedmetadata", apply);
      audio?.removeEventListener("loadedmetadata", apply);
    };
  }, [videoRef, audioRef, audioSource, source, volume, muted, rate]);

  const shownMs = scrubMs ?? currentMs;
  const hotkey = useHotkeyLabels();
  const [typesetting, setTypesetting] = useAtom(typesettingModeAtom);
  const [playheadSelection, setPlayheadSelection] = useAtom(
    playheadSelectionAtom,
  );
  const following = playheadSelection === "follow";
  const [loopSelection, setLoopSelection] = useAtom(loopSelectionAtom);

  return (
    <>
      <div className="media-controls" role="group" aria-label="Media controls">
        <Group gap={4} wrap="nowrap">
          <Hint label="Previous frame" shortcut={hotkey("nav.framePrev")}>
            <ActionIcon
              variant="subtle"
              aria-label="Previous frame"
              onClick={() => onStepFrame(-1)}
            >
              <StepBack size={18} />
            </ActionIcon>
          </Hint>
          <Hint label="Play / pause" shortcut={hotkey("playback.toggle")}>
            <ActionIcon
              variant="subtle"
              aria-label={playing ? "Pause" : "Play"}
              onClick={onTogglePlay}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </ActionIcon>
          </Hint>
          <Hint label="Next frame" shortcut={hotkey("nav.frameNext")}>
            <ActionIcon
              variant="subtle"
              aria-label="Next frame"
              onClick={() => onStepFrame(1)}
            >
              <StepForward size={18} />
            </ActionIcon>
          </Hint>
        </Group>

        <Text size="xs" ff="monospace" className="media-controls-time">
          {formatAssTimeMs(shownMs)} / {formatAssTimeMs(durationMs)}
        </Text>

        <Hint label="Seek" className="media-controls-seek">
          <Slider
            aria-label="Seek"
            min={0}
            max={Math.max(durationMs, 1)}
            value={Math.min(shownMs, Math.max(durationMs, 1))}
            onChange={setScrubMs}
            onChangeEnd={(ms) => {
              onSeek(ms);
              setScrubMs(null);
            }}
            label={null}
            disabled={durationMs <= 0}
          />
        </Hint>

        <Group gap={4} wrap="nowrap">
          <Hint label={muted ? "Unmute" : "Mute"}>
            <ActionIcon
              variant="subtle"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={() => setMuted((value) => !value)}
            >
              {muted || volume === 0 ? (
                <VolumeX size={18} />
              ) : (
                <Volume2 size={18} />
              )}
            </ActionIcon>
          </Hint>
          <Hint label="Volume" className="media-controls-volume">
            <Slider
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(value) => {
                setVolume(value);
                setMuted(false);
              }}
              label={null}
            />
          </Hint>
        </Group>

        <Hint label="Playback speed">
          <Select
            aria-label="Playback speed"
            w={84}
            allowDeselect={false}
            data={PLAYBACK_RATES.map((value) => ({
              value,
              label: `${value}x`,
            }))}
            value={String(rate)}
            onChange={(value) => {
              if (value) setRate(Number(value));
            }}
          />
        </Hint>
      </div>

      <Group className="media-actions" gap="xs" wrap="nowrap">
        <Hint label="Play Current: play the selected subtitle, then pause at its end">
          <ActionIcon
            variant="default"
            aria-label="Play Current"
            disabled={!canPlayCurrent}
            onClick={onPlayCurrent}
          >
            <SquarePlay size={18} />
          </ActionIcon>
        </Hint>
        <Hint label="Play Next: select the next subtitle and play it">
          <ActionIcon
            variant="default"
            aria-label="Play Next"
            disabled={!canPlayNext}
            onClick={onPlayNext}
          >
            <SkipForward size={18} />
          </ActionIcon>
        </Hint>
        <Hint
          label="Play selected lines"
          shortcut={hotkey("playback.playSelection")}
        >
          <ActionIcon
            variant="default"
            aria-label="Play selected lines"
            disabled={!canPlaySelection}
            onClick={onPlaySelection}
          >
            <ListVideo size={18} />
          </ActionIcon>
        </Hint>
        <Hint
          label="Play selected lines to end"
          shortcut={hotkey("playback.playSelectionToEnd")}
        >
          <ActionIcon
            variant="default"
            aria-label="Play selected lines to end"
            disabled={!canPlaySelection}
            onClick={onPlaySelectionToEnd}
          >
            <FastForward size={18} />
          </ActionIcon>
        </Hint>
        <Hint label="Loop selection: repeat the played line or selection">
          <ActionIcon
            variant={loopSelection ? "light" : "default"}
            aria-label="Loop selection"
            aria-pressed={loopSelection}
            onClick={() => setLoopSelection(!loopSelection)}
          >
            <Repeat size={18} />
          </ActionIcon>
        </Hint>
        <Hint label="Insert Here: add a new subtitle at the current time">
          <ActionIcon
            variant="default"
            aria-label="Insert Here"
            onClick={onInsertHere}
          >
            <ListPlus size={18} />
          </ActionIcon>
        </Hint>
        <Hint
          label={`Follow playhead: Selects the subtitle under the playhead while playing`}
        >
          <ActionIcon
            variant={following ? "filled" : "default"}
            aria-label="Follow playhead"
            aria-pressed={following}
            onClick={() =>
              setPlayheadSelection(following ? "preserve" : "follow")
            }
          >
            <Crosshair size={18} />
          </ActionIcon>
        </Hint>
        <Hint label="Visual typesetting: drag position, rotation, clip and scale on the video">
          <ActionIcon
            variant={typesetting ? "filled" : "default"}
            aria-label="Visual typesetting"
            aria-pressed={typesetting}
            onClick={() => setTypesetting((value) => !value)}
          >
            <Move size={18} />
          </ActionIcon>
        </Hint>
        <VideoOptionsMenu />
      </Group>
    </>
  );
};
