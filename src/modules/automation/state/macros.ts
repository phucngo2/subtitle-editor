import { atomWithStorage } from "jotai/utils";
import { SAMPLE_MACRO_SOURCE } from "@/modules/automation/config/sampleMacro";

/** A Lua source the user added: a file from a folder, a picked file, or pasted code. */
export type MacroSource = {
  id: string;
  name: string;
  code: string;
};

export const macroSourcesAtom = atomWithStorage<MacroSource[]>(
  "automation.macros",
  [SAMPLE_MACRO_SOURCE],
);
