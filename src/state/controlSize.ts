import { atomWithStorage } from "jotai/utils";

/** Size of buttons, fields and icon buttons across the app. */
export type ControlSize = "default" | "large";

/** Default matches the compact Mantine `xs` controls. */
export const controlSizeAtom = atomWithStorage<ControlSize>(
  "app.controlSize",
  "default",
);

/** Text size as a percentage of the base size. 100 is the default. */
export const TEXT_SIZE_MIN = 80;
export const TEXT_SIZE_MAX = 140;
export const TEXT_SIZE_STEP = 10;

export const textSizeAtom = atomWithStorage<number>("app.textSize", 100);
