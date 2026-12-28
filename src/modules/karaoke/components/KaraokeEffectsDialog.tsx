import {
  Alert,
  Button,
  Code,
  Group,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { KARAOKE_EFFECT_PRESETS } from "@/modules/karaoke/config/karaokeEffects";
import { editScriptAtom, scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, revealAtom, selectedIdsAtom } from "@/state/ui";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import { hasKaraoke } from "@/modules/karaoke/utils/karaoke";
import {
  applyTemplates,
  GENERATED_EFFECT,
  parseTemplate,
  removeGeneratedLines,
} from "@/modules/tools/utils/templater";
import { createCanvasTextMeasure } from "@/modules/styles/utils/fonts";
import { notify } from "@/helpers/notify";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

/**
 * Karaoke effects through templates, like Aegisub's Karaoke Templater. Presets add template comment
 * lines that can then be edited like any line; Apply turns karaoke lines into effect lines.
 */
export const KaraokeEffectsDialog = () => {
  const script = useAtomValue(scriptAtom);
  const editScript = useSetAtom(editScriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setSelectedIds = useSetAtom(selectedIdsAtom);
  const setReveal = useSetAtom(revealAtom);
  const setDialog = useSetAtom(dialogAtom);
  const activeStyle =
    script.events.find(
      (event) => event.id === selectedIds[selectedIds.length - 1],
    )?.style ??
    script.styles[0]?.Name ??
    "Default";
  const [presetId, setPresetId] = useState(KARAOKE_EFFECT_PRESETS[0].id);
  const [style, setStyle] = useState<string | null>(activeStyle);
  const [fx, setFx] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const counts = useMemo(() => {
    let templates = 0;
    let karaoke = 0;
    let generated = 0;
    for (const event of script.events) {
      const effect = event.effect.trim().toLowerCase();
      if (event.comment && parseTemplate(event)) templates += 1;
      else if (effect === GENERATED_EFFECT) generated += 1;
      else if (hasKaraoke(event.text)) karaoke += 1;
    }
    return { templates, karaoke, generated };
  }, [script.events]);

  const preset =
    KARAOKE_EFFECT_PRESETS.find((item) => item.id === presetId) ??
    KARAOKE_EFFECT_PRESETS[0];

  const addPreset = () => {
    if (!style) return;
    const name = fx.trim().replace(/[\\{}\s]/g, "");
    const lines = preset.templates.map((template) =>
      createSubtitleItem({
        start: 0,
        end: 0,
        style,
        comment: true,
        effect: [
          "template",
          template.kind,
          template.kind === "syl" || template.kind === "furi" ? "noblank" : "",
          name ? `fx ${name}` : "",
        ]
          .filter(Boolean)
          .join(" "),
        text: template.text,
      }),
    );
    // Templates go first, where Aegisub users expect them.
    editScript((s) => ({ ...s, events: [...lines, ...s.events] }));
    setSelectedIds(lines.map((line) => line.id));
    setReveal({ id: lines[0].id });
    notify(
      `Added the "${preset.label}" template. Edit its text like any line.`,
    );
  };

  const apply = () => {
    const result = applyTemplates(script, createCanvasTextMeasure());
    setWarnings(result.warnings);
    if (result.karaokeLines === 0) {
      notify("No karaoke lines use a templated style.");
      return;
    }
    editScript(() => result.script);
    notify(
      `Generated ${result.generated} effect line(s) from ${result.karaokeLines} karaoke line(s).`,
    );
  };

  const remove = () => {
    editScript((s) => removeGeneratedLines(s));
    setWarnings([]);
    notify("Removed the generated effect lines.");
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Text size="sm" c="dimmed">
          {counts.templates} template(s), {counts.karaoke} karaoke line(s) and{" "}
          {counts.generated} generated effect line(s) in this script.
        </Text>

        <Stack gap="xs">
          <Text fw={500}>Add an effect</Text>
          <Select
            label="Preset"
            description={preset.description}
            data={KARAOKE_EFFECT_PRESETS.map((item) => ({
              value: item.id,
              label: item.label,
            }))}
            value={presetId}
            allowDeselect={false}
            onChange={(value) => value && setPresetId(value)}
          />
          <Group grow align="flex-start">
            <Select
              label="Style"
              description="The template applies to karaoke lines in this style"
              data={script.styles.map((item) => item.Name)}
              value={style}
              allowDeselect={false}
              onChange={setStyle}
            />
            <TextInput
              label="Inline-fx (optional)"
              description="Only syllables marked \-name"
              placeholder="e.g. paint"
              value={fx}
              onChange={(e) => setFx(e.currentTarget.value)}
            />
          </Group>
          <Group justify="flex-end">
            <Button
              variant="default"
              leftSection={<Plus size={16} aria-hidden="true" />}
              disabled={!style}
              onClick={addPreset}
            >
              Add template
            </Button>
          </Group>
        </Stack>

        <Stack gap={4}>
          <Text fw={500}>Writing templates</Text>
          <Text size="sm" c="dimmed">
            A template is a comment line whose Effect is{" "}
            <Code>template syl</Code>, <Code>template line</Code>,{" "}
            <Code>template pre-line</Code> or <Code>template furi</Code>,
            optionally followed by <Code>noblank</Code>, <Code>fx name</Code>,{" "}
            <Code>all</Code>, <Code>keeptags</Code> or <Code>loop n</Code>.
            Karaoke lines in the same style become comments with Effect{" "}
            <Code>karaoke</Code>, and the output lines get Effect{" "}
            <Code>fx</Code>.
          </Text>
          <Text size="sm" c="dimmed">
            Variables: <Code>$start $end $mid $dur $kdur $i</Code>, positions{" "}
            <Code>$left $center $right $top $middle $bottom $x $y</Code> (add{" "}
            <Code>s</Code> or <Code>l</Code> for syllable or line, e.g.{" "}
            <Code>$scenter</Code>), and <Code>$lstart $lend $layer $style</Code>
            . Expressions go between exclamation marks, such as{" "}
            <Code>!$start/10+30!</Code>, with{" "}
            <Code>retime(&quot;syl&quot;,-200,0)</Code>, <Code>relayer(2)</Code>
            , <Code>round</Code>, <Code>min</Code>, <Code>max</Code> and{" "}
            <Code>random</Code>. Lua code lines are not supported.
          </Text>
        </Stack>

        {warnings.length > 0 && (
          <Alert color="orange" title="Some templates were skipped">
            {warnings.map((warning) => (
              <Text key={warning} size="sm">
                {warning}
              </Text>
            ))}
          </Alert>
        )}
      </DialogContent>
      <DialogFooter justify="space-between">
        <Button
          variant="default"
          color="red"
          disabled={counts.generated === 0}
          onClick={remove}
        >
          Remove effects
        </Button>
        <Group gap="xs">
          <Button variant="default" onClick={() => setDialog(null)}>
            Close
          </Button>
          <Button disabled={counts.templates === 0} onClick={apply}>
            Apply templates
          </Button>
        </Group>
      </DialogFooter>
    </DialogLayout>
  );
};
