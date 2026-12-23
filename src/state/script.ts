import { atom } from "jotai";
import { createEmptyScript } from "../utils/ass/ass";
import type { AssScript } from "../utils/ass/types";

/** The subtitle script shared by the File screen and, later, the Editor. */
export const scriptAtom = atom<AssScript>(createEmptyScript());
