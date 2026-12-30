import { NumberInput, Select, Switch, TextInput } from "@mantine/core";
import { useAtom, useAtomValue } from "jotai";
import { scriptAtom } from "@/modules/ass/state/script";
import {
  newSubtitleActorAtom,
  newSubtitleLayerAtom,
  newSubtitleStyleAtom,
} from "@/modules/settings/state/preferences";
import { SettingsGroup } from "./SettingsGroup";

/** Style, actor and layer for new subtitles. Each one follows the selected subtitle unless fixed here. */
export const NewSubtitleDefaults = () => {
  const script = useAtomValue(scriptAtom);
  const [style, setStyle] = useAtom(newSubtitleStyleAtom);
  const [actor, setActor] = useAtom(newSubtitleActorAtom);
  const [layer, setLayer] = useAtom(newSubtitleLayerAtom);
  const styleNames = script.styles.map((item) => item.Name);
  const fallbackStyle = styleNames[0] ?? "Default";

  return (
    <>
      <SettingsGroup
        title="Style"
        description={
          style === null
            ? "Follows the selected subtitle's style."
            : "Every new subtitle uses this style."
        }
        action={
          <Switch
            aria-label="Follow selected style"
            checked={style === null}
            onChange={(event) =>
              setStyle(event.currentTarget.checked ? null : fallbackStyle)
            }
          />
        }
      >
        {style !== null && (
          <Select
            aria-label="New subtitle style"
            data={styleNames}
            value={style}
            allowDeselect={false}
            onChange={(value) => {
              if (value !== null) setStyle(value);
            }}
          />
        )}
      </SettingsGroup>
      <SettingsGroup
        title="Actor"
        description={
          actor === null
            ? "Follows the selected subtitle's actor."
            : "Every new subtitle uses this actor."
        }
        action={
          <Switch
            aria-label="Follow selected actor"
            checked={actor === null}
            onChange={(event) =>
              setActor(event.currentTarget.checked ? null : "")
            }
          />
        }
      >
        {actor !== null && (
          <TextInput
            aria-label="New subtitle actor"
            value={actor}
            onChange={(event) => setActor(event.currentTarget.value)}
          />
        )}
      </SettingsGroup>
      <SettingsGroup
        title="Layer"
        description={
          layer === null
            ? "Follows the selected subtitle's layer."
            : "Every new subtitle uses this layer."
        }
        action={
          <Switch
            aria-label="Follow selected layer"
            checked={layer === null}
            onChange={(event) =>
              setLayer(event.currentTarget.checked ? null : 0)
            }
          />
        }
      >
        {layer !== null && (
          <NumberInput
            aria-label="New subtitle layer"
            min={0}
            allowDecimal={false}
            value={layer}
            onChange={(value) => {
              if (typeof value === "number")
                setLayer(Math.max(0, Math.round(value)));
            }}
          />
        )}
      </SettingsGroup>
    </>
  );
};
