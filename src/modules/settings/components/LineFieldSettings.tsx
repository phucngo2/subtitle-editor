import { Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { showLineFieldsAtom } from "@/modules/subtitles/state/subtitleStats";
import { SettingsGroup } from "./SettingsGroup";

export const LineFieldSettings = () => {
  const [showLineFields, setShowLineFields] = useAtom(showLineFieldsAtom);

  return (
    <SettingsGroup
      title="Line fields"
      description="Shows the Layer, Actor, Effect and margin fields in the subtitle editor. They apply to every selected line."
      action={
        <Switch
          aria-label="Line fields"
          checked={showLineFields}
          onChange={(event) => setShowLineFields(event.currentTarget.checked)}
        />
      }
    />
  );
};
