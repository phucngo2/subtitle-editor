import { Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { spellCheckAtom } from "@/modules/subtitles/state/spellCheck";
import { SettingsGroup } from "./SettingsGroup";

export const SpellCheckSettings = () => {
  const [enabled, setEnabled] = useAtom(spellCheckAtom);

  return (
    <SettingsGroup
      title="Spell check"
      description="Underlines misspelled words in the subtitle text box. Uses the system spell checker. Text is not sent anywhere."
      action={
        <Switch
          aria-label="Spell check"
          checked={enabled}
          onChange={(event) => setEnabled(event.currentTarget.checked)}
        />
      }
    />
  );
};
