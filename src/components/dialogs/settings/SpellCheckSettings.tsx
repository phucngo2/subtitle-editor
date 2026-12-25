import { Paper, Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { spellCheckAtom } from "../../../state/spellCheck";

export const SpellCheckSettings = () => {
  const [enabled, setEnabled] = useAtom(spellCheckAtom);

  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap={4}>
        <Switch
          label="Spell check subtitle text"
          description="Underlines misspelled words in the subtitle text box. Uses the system spell checker. Text is not sent anywhere."
          checked={enabled}
          onChange={(event) => setEnabled(event.currentTarget.checked)}
        />
      </Stack>
    </Paper>
  );
};
