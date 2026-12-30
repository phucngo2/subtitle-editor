import { beforeEach, describe, expect, it, vi } from "vitest";
import { FFMPEG_PROGRESS_EVENT } from "@/config/events";
import {
  canManageFfmpeg,
  downloadFfmpeg,
  getFfmpegStatus,
  getHardwareDecoders,
  type FfmpegProgress,
} from "@/modules/media/utils/ffmpeg";
import {
  canExportMedia,
  exportSnapshot,
  extractAudio,
  pickAudioPath,
  pickMediaSource,
  pickSnapshotPath,
} from "@/modules/media/utils/exportMedia";
import { detectKeyframesFromVideo } from "@/modules/media/utils/keyframeDetection";
import { detectFrameTimesFromVideo } from "@/modules/media/utils/frameTimes";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
  listen: vi.fn(),
  open: vi.fn(),
  save: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
  isTauri: mocks.isTauri,
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: mocks.listen }));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.open,
  save: mocks.save,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isTauri.mockReturnValue(true);
});

describe("FFmpeg availability on the desktop", () => {
  it("reports the install failure when the status command rejects", async () => {
    mocks.invoke.mockRejectedValue(new Error("ffmpeg_status failed"));

    await expect(getFfmpegStatus()).rejects.toThrow("ffmpeg_status failed");
  });

  it("returns no hardware decoders when the probe command fails, instead of throwing", async () => {
    mocks.invoke.mockRejectedValue(new Error("ffmpeg binary missing"));

    await expect(getHardwareDecoders()).resolves.toEqual([]);
    expect(mocks.invoke).toHaveBeenCalledWith("ffmpeg_hwaccels");
  });

  it("returns the decoders the binary reports", async () => {
    mocks.invoke.mockResolvedValue(["videotoolbox", "cuda"]);

    await expect(getHardwareDecoders()).resolves.toEqual([
      "videotoolbox",
      "cuda",
    ]);
  });
});

describe("FFmpeg outside the desktop app", () => {
  beforeEach(() => {
    mocks.isTauri.mockReturnValue(false);
  });

  it("does not offer management and never calls the binary", async () => {
    expect(canManageFfmpeg()).toBe(false);
    await expect(getHardwareDecoders()).resolves.toEqual([]);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("disables snapshot and audio export", () => {
    expect(canExportMedia()).toBe(false);
  });

  it("does not run keyframe or frame detection without a native picker", async () => {
    await expect(detectKeyframesFromVideo()).resolves.toBeNull();
    await expect(detectFrameTimesFromVideo()).resolves.toBeNull();
    expect(mocks.open).toHaveBeenCalledTimes(2);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});

describe("downloadFfmpeg", () => {
  it("forwards progress events and removes the listener after success", async () => {
    const unlisten = vi.fn();
    let handler: ((event: { payload: FfmpegProgress }) => void) | undefined;
    mocks.listen.mockImplementation(async (_name, cb) => {
      handler = cb;
      return unlisten;
    });
    mocks.invoke.mockResolvedValue({
      ffmpegPath: "/app/ffmpeg",
      ffprobePath: "/app/ffprobe",
      downloaded: true,
    });
    const onProgress = vi.fn();

    const status = await downloadFfmpeg(onProgress);
    handler?.({
      payload: {
        stage: "downloading",
        downloadedBytes: 10,
        totalBytes: 100,
      },
    });

    expect(mocks.listen).toHaveBeenCalledWith(
      FFMPEG_PROGRESS_EVENT,
      expect.any(Function),
    );
    expect(status.downloaded).toBe(true);
    expect(onProgress).toHaveBeenCalledWith({
      stage: "downloading",
      downloadedBytes: 10,
      totalBytes: 100,
    });
    expect(unlisten).toHaveBeenCalledTimes(1);
  });

  it("rejects with the reason and still removes the listener when the download fails", async () => {
    const unlisten = vi.fn();
    mocks.listen.mockResolvedValue(unlisten);
    mocks.invoke.mockRejectedValue(new Error("network unreachable"));

    await expect(downloadFfmpeg(vi.fn())).rejects.toThrow(
      "network unreachable",
    );
    expect(unlisten).toHaveBeenCalledTimes(1);
  });

  it("does not call the download command when the listener cannot be attached", async () => {
    mocks.listen.mockRejectedValue(new Error("event bridge unavailable"));

    await expect(downloadFfmpeg(vi.fn())).rejects.toThrow(
      "event bridge unavailable",
    );
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});

describe("export commands", () => {
  it("sends the snapshot request with a whole millisecond time and the hardware flag", async () => {
    mocks.invoke.mockResolvedValue(undefined);

    await exportSnapshot("/v/movie.mkv", 1234.6, "/out/frame.png", true);

    expect(mocks.invoke).toHaveBeenCalledWith("export_snapshot", {
      path: "/v/movie.mkv",
      timeMs: 1235,
      output: "/out/frame.png",
      hardwareDecoding: true,
    });
  });

  it("does not retry a failed snapshot when hardware decoding is on, so the error reaches the caller", async () => {
    mocks.invoke.mockRejectedValue(new Error("hwaccel init failed"));

    await expect(
      exportSnapshot("/v/movie.mkv", 0, "/out/frame.png", true),
    ).rejects.toThrow("hwaccel init failed");
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledWith(
      "export_snapshot",
      expect.objectContaining({ hardwareDecoding: true }),
    );
  });

  it("sends the audio extraction request shape", async () => {
    mocks.invoke.mockResolvedValue(undefined);

    await extractAudio("/v/movie.mkv", "/out/audio.wav");

    expect(mocks.invoke).toHaveBeenCalledWith("extract_audio", {
      path: "/v/movie.mkv",
      output: "/out/audio.wav",
    });
  });

  it("propagates an audio extraction failure such as a missing ffmpeg", async () => {
    mocks.invoke.mockRejectedValue(new Error("ffmpeg not found"));

    await expect(extractAudio("/v/a.mkv", "/out/a.wav")).rejects.toThrow(
      "ffmpeg not found",
    );
  });
});

describe("native pickers", () => {
  it("asks for a video source with the video filter and returns null on cancel", async () => {
    mocks.open.mockResolvedValue(null);

    await expect(pickMediaSource()).resolves.toBeNull();
    expect(mocks.open).toHaveBeenCalledWith(
      expect.objectContaining({
        multiple: false,
        directory: false,
        filters: [{ name: "Video", extensions: expect.any(Array) }],
      }),
    );
  });

  it("uses a PNG/JPEG filter and a snapshot default name", async () => {
    mocks.save.mockResolvedValue("/out/shot.jpg");

    await expect(pickSnapshotPath()).resolves.toBe("/out/shot.jpg");
    expect(mocks.save).toHaveBeenCalledWith({
      defaultPath: "snapshot.png",
      filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg"] }],
    });
  });

  it("uses a WAV/M4A/MP3 filter and an audio default name", async () => {
    mocks.save.mockResolvedValue(null);

    await expect(pickAudioPath()).resolves.toBeNull();
    expect(mocks.save).toHaveBeenCalledWith({
      defaultPath: "audio.wav",
      filters: [{ name: "Audio", extensions: ["wav", "m4a", "mp3"] }],
    });
  });
});

describe("ffprobe-backed detection", () => {
  it("rejects when ffprobe is missing, so the caller can show the reason", async () => {
    mocks.open.mockResolvedValue("/v/movie.mkv");
    mocks.invoke.mockRejectedValue(new Error("ffprobe not found"));

    await expect(detectKeyframesFromVideo()).rejects.toThrow(
      "ffprobe not found",
    );
    await expect(detectFrameTimesFromVideo()).rejects.toThrow(
      "ffprobe not found",
    );
  });

  it("converts keyframe seconds from the picked file and sends the path", async () => {
    mocks.open.mockResolvedValue("/v/movie.mkv");
    mocks.invoke.mockResolvedValue([2, 0.5, 2]);

    await expect(detectKeyframesFromVideo()).resolves.toEqual([500, 2000]);
    expect(mocks.invoke).toHaveBeenCalledWith("detect_keyframes", {
      path: "/v/movie.mkv",
    });
  });

  it("sends the path to frame detection and converts seconds to milliseconds", async () => {
    mocks.open.mockResolvedValue("/v/movie.mkv");
    mocks.invoke.mockResolvedValue([0.04, 0.08]);

    await expect(detectFrameTimesFromVideo()).resolves.toEqual([40, 80]);
    expect(mocks.invoke).toHaveBeenCalledWith("detect_frame_times", {
      path: "/v/movie.mkv",
    });
  });
});
