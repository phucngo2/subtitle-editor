import { Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { updateCheckEnabledAtom } from "../../../state/update";
import { SettingsGroup } from "./SettingsGroup";

export const UpdateSettings = () => {
  const [enabled, setEnabled] = useAtom(updateCheckEnabledAtom);

  return (
    <SettingsGroup
      title="Updates"
      description="Checks GitHub for a newer release when the app starts. Web never checks."
      action={
        <Switch
          aria-label="Updates"
          checked={enabled}
          onChange={(event) => setEnabled(event.currentTarget.checked)}
        />
      }
    />
  );
};
