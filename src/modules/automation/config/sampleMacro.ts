import type { MacroSource } from "@/modules/automation/state/macros";

const SAMPLE_CODE = `-- Moves the selected lines one second later.
aegisub.register_macro("Shift selected by 1 second", "Adds 1000 ms to the start and end of each selected line", function(subs, selected)
  for _, i in ipairs(selected) do
    local line = subs[i]
    line.start_time = line.start_time + 1000
    line.end_time = line.end_time + 1000
    subs[i] = line
  end
  return selected
end)
`;

/** Seed macro shown on first run so the Automation dialog is never empty. */
export const SAMPLE_MACRO_SOURCE: MacroSource = {
  id: "sample-shift",
  name: "sample-shift.lua",
  code: SAMPLE_CODE,
};
