import { Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import {
  showCharacterCountAtom,
  showCpsAtom,
  showLineFieldsAtom,
  showLongestLineAtom,
} from "../../../state/subtitleStats";
import { SettingsGroup } from "./SettingsGroup";

export const SubtitleStatsSettings = () => {
  const [showCharacterCount, setShowCharacterCount] = useAtom(
    showCharacterCountAtom,
  );
  const [showLongestLine, setShowLongestLine] = useAtom(showLongestLineAtom);
  const [showCps, setShowCps] = useAtom(showCpsAtom);
  const [showLineFields, setShowLineFields] = useAtom(showLineFieldsAtom);

  return (
    <Stack gap="lg">
      <SettingsGroup
        title="Line fields"
        description="Shows the Layer, Actor, Effect and margin fields in the subtitle editor."
        action={
          <Switch
            aria-label="Line fields"
            checked={showLineFields}
            onChange={(event) => setShowLineFields(event.currentTarget.checked)}
          />
        }
      />
      <SettingsGroup
        title="Character count"
        description="Shows the number of characters in the selected subtitle."
        action={
          <Switch
            aria-label="Character count"
            checked={showCharacterCount}
            onChange={(event) =>
              setShowCharacterCount(event.currentTarget.checked)
            }
          />
        }
      />
      <SettingsGroup
        title="Longest line length (LLL)"
        description="Shows the length of the longest line in the selected subtitle."
        action={
          <Switch
            aria-label="Longest line length"
            checked={showLongestLine}
            onChange={(event) =>
              setShowLongestLine(event.currentTarget.checked)
            }
          />
        }
      />
      <SettingsGroup
        title="Reading speed (CPS)"
        description="Shows the characters per second of the selected subtitle."
        action={
          <Switch
            aria-label="Reading speed"
            checked={showCps}
            onChange={(event) => setShowCps(event.currentTarget.checked)}
          />
        }
      />
    </Stack>
  );
};
