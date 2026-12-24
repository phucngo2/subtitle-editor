declare module "libass-wasm" {
  type SubtitleRendererOptions = {
    canvas: HTMLCanvasElement;
    subContent: string;
    workerUrl: string;
    fallbackFont: string;
    fonts?: string[];
    onReady?: () => void;
    onError?: (error: unknown) => void;
    libassMemoryLimit?: number;
    libassGlyphLimit?: number;
  };

  export default class SubtitlesOctopus {
    constructor(options: SubtitleRendererOptions);
    worker: Worker | null;
    setTrack: (content: string) => void;
    setCurrentTime: (seconds: number) => void;
    setIsPaused: (paused: boolean, seconds: number) => void;
    setRate: (rate: number) => void;
    resize: (width: number, height: number) => void;
    dispose: () => void;
  }
}
