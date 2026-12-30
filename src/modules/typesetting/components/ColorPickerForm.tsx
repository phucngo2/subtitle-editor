import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import {
  Button,
  ColorSwatch,
  Group,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useAtom } from "jotai";
import { Pipette } from "lucide-react";
import { useState } from "react";
import { NumberField } from "@/components/NumberField";
import {
  MAX_RECENT_COLORS,
  recentColorsAtom,
} from "@/modules/typesetting/state/colorPicker";
import { notify } from "@/helpers/notify";
import {
  assColorToRgb,
  hexToRgb,
  hslToRgb,
  hsvToRgb,
  rgbToAssColor,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  type Rgb,
} from "@/modules/typesetting/utils/colorSpace";

type ColorPickerFormProps = {
  initialColor: string | null;
  onPickFromVideo: () => void;
  onClose: () => void;
};

const toInt = (value: string | number, max: number) =>
  Math.min(max, Math.max(0, Math.round(Number(value) || 0)));

/** Form state lives here so it resets each time the modal opens. */
export const ColorPickerForm = ({
  initialColor,
  onPickFromVideo,
  onClose,
}: ColorPickerFormProps) => {
  const [rgb, setRgb] = useState<Rgb>(
    () => hexToRgb(initialColor ?? "") ?? { r: 255, g: 255, b: 255 },
  );
  // The text fields keep their own draft so partial typing isn't overwritten by the computed value.
  const [hexDraft, setHexDraft] = useState(() => rgbToHex(rgb));
  const [assDraft, setAssDraft] = useState(() => rgbToAssColor(rgb));
  const [recent, setRecent] = useAtom(recentColorsAtom);

  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  const hex = rgbToHex(rgb);
  const ass = rgbToAssColor(rgb);
  const html = hex;

  const update = (next: Rgb) => {
    setRgb(next);
    setHexDraft(rgbToHex(next));
    setAssDraft(rgbToAssColor(next));
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setRecent(
        [hex, ...recent.filter((c) => c !== hex)].slice(0, MAX_RECENT_COLORS),
      );
      notify(`Copied ${value}`);
    } catch {
      notify("Could not write to the clipboard.");
    }
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap="md">
          <Group gap="md" wrap="nowrap" align="center">
            <ColorSwatch
              color={hex}
              size={56}
              radius="md"
              aria-label="Current color"
            />
            <Stack gap={2}>
              <Text size="sm" fw={500}>
                Current color
              </Text>
              <Text size="xs" c="dimmed">
                Edit any field; the others update to match.
              </Text>
            </Stack>
          </Group>

          <Group grow align="flex-start" gap="xs">
            {(["r", "g", "b"] as const).map((channel) => (
              <NumberField
                key={channel}
                label={channel.toUpperCase()}
                value={rgb[channel]}
                min={0}
                max={255}
                allowDecimal={false}
                onChange={(value) =>
                  update({ ...rgb, [channel]: toInt(value, 255) })
                }
              />
            ))}
          </Group>

          <Group grow align="flex-start" gap="xs">
            <NumberField
              label="H"
              suffix="°"
              value={Math.round(hsl.h)}
              min={0}
              max={359}
              allowDecimal={false}
              onChange={(value) =>
                update(hslToRgb({ ...hsl, h: toInt(value, 359) }))
              }
            />
            <NumberField
              label="S"
              suffix="%"
              value={Math.round(hsl.s)}
              min={0}
              max={100}
              allowDecimal={false}
              onChange={(value) =>
                update(hslToRgb({ ...hsl, s: toInt(value, 100) }))
              }
            />
            <NumberField
              label="L"
              suffix="%"
              value={Math.round(hsl.l)}
              min={0}
              max={100}
              allowDecimal={false}
              onChange={(value) =>
                update(hslToRgb({ ...hsl, l: toInt(value, 100) }))
              }
            />
          </Group>

          <Group grow align="flex-start" gap="xs">
            <NumberField
              label="Hue (HSV)"
              suffix="°"
              value={Math.round(hsv.h)}
              min={0}
              max={359}
              allowDecimal={false}
              onChange={(value) =>
                update(hsvToRgb({ ...hsv, h: toInt(value, 359) }))
              }
            />
            <NumberField
              label="Saturation (HSV)"
              suffix="%"
              value={Math.round(hsv.s)}
              min={0}
              max={100}
              allowDecimal={false}
              onChange={(value) =>
                update(hsvToRgb({ ...hsv, s: toInt(value, 100) }))
              }
            />
            <NumberField
              label="Value"
              suffix="%"
              value={Math.round(hsv.v)}
              min={0}
              max={100}
              allowDecimal={false}
              onChange={(value) =>
                update(hsvToRgb({ ...hsv, v: toInt(value, 100) }))
              }
            />
          </Group>

          <TextInput
            label="HTML hex"
            description="Used for web and CSS colors (#RRGGBB)."
            value={hexDraft}
            error={
              hexToRgb(hexDraft) || hexDraft === "" ? undefined : "Use #RRGGBB"
            }
            onChange={(event) => {
              const value = event.currentTarget.value;
              setHexDraft(value);
              const parsed = hexToRgb(value);
              if (parsed) {
                setRgb(parsed);
                setAssDraft(rgbToAssColor(parsed));
              }
            }}
            rightSection={
              <Button
                variant="subtle"
                size="compact-xs"
                onClick={() => copy(html)}
              >
                Copy
              </Button>
            }
            rightSectionWidth={64}
          />

          <TextInput
            label="ASS color"
            description="Used in .ass override tags (&HBBGGRR&)."
            value={assDraft}
            error={
              assColorToRgb(assDraft) || assDraft === ""
                ? undefined
                : "Use &HBBGGRR&"
            }
            onChange={(event) => {
              const value = event.currentTarget.value;
              setAssDraft(value);
              const parsed = assColorToRgb(value);
              // Only the other field is rewritten, so the text being typed keeps its caret and form.
              if (parsed) {
                setRgb(parsed);
                setHexDraft(rgbToHex(parsed));
              }
            }}
            rightSection={
              <Button
                variant="subtle"
                size="compact-xs"
                onClick={() => copy(ass)}
              >
                Copy
              </Button>
            }
            rightSectionWidth={64}
          />

          {recent.length > 0 && (
            <Stack gap={4}>
              <Text size="sm" fw={500}>
                Recent colors
              </Text>
              <SimpleGrid cols={8} spacing={4}>
                {recent.map((color) => (
                  <UnstyledButton
                    key={color}
                    aria-label={`Use recent color ${color}`}
                    onClick={() => {
                      const parsed = hexToRgb(color);
                      if (parsed) update(parsed);
                    }}
                  >
                    <ColorSwatch color={color} size={22} radius="sm" />
                  </UnstyledButton>
                ))}
              </SimpleGrid>
            </Stack>
          )}
        </Stack>
      </DialogContent>

      <DialogFooter justify="space-between">
        <Button
          variant="default"
          leftSection={<Pipette size={16} aria-hidden="true" />}
          onClick={onPickFromVideo}
        >
          Pick from video
        </Button>
        <Button variant="default" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
