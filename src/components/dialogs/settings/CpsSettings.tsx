import { Button, Group } from "@mantine/core";
import { useAtom } from "jotai";
import { NumberField } from "../../NumberField";
import { DEFAULT_CPS_THRESHOLDS, cpsThresholdsAtom } from "../../../state/cps";
import { SettingsGroup } from "./SettingsGroup";

const MAX_CPS = 100;

export const CpsSettings = () => {
  const [thresholds, setThresholds] = useAtom(cpsThresholdsAtom);

  return (
    <SettingsGroup
      title="Reading speed (characters per second)"
      description="Subtitles at or above these values are highlighted in the list and the editor."
    >
      <Group grow>
        <NumberField
          label="Warning"
          min={1}
          max={thresholds.danger - 1}
          value={thresholds.warning}
          onChange={(value) => {
            const warning = Number(value);
            if (Number.isFinite(warning) && warning > 0) {
              setThresholds({ ...thresholds, warning });
            }
          }}
        />
        <NumberField
          label="Danger"
          min={thresholds.warning + 1}
          max={MAX_CPS}
          value={thresholds.danger}
          onChange={(value) => {
            const danger = Number(value);
            if (Number.isFinite(danger) && danger > 0) {
              setThresholds({ ...thresholds, danger });
            }
          }}
        />
      </Group>
      <Button
        size="compact-sm"
        variant="subtle"
        onClick={() => setThresholds(DEFAULT_CPS_THRESHOLDS)}
        style={{ alignSelf: "flex-start" }}
      >
        Reset to defaults ({DEFAULT_CPS_THRESHOLDS.warning} /{" "}
        {DEFAULT_CPS_THRESHOLDS.danger})
      </Button>
    </SettingsGroup>
  );
};
