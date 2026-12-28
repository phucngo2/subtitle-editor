import {
  Button,
  Fieldset,
  Group,
  Select,
  Stack,
  Switch,
  Text,
  Tooltip,
} from "@mantine/core";
import { useAtom, useAtomValue, useStore } from "jotai";
import { RESET } from "jotai/utils";
import type { ReactNode } from "react";
import {
  MANTINE_COLOR_NAMES,
  SYNTAX_CATEGORIES,
  type SyntaxCategoryKey,
  type SyntaxColor,
} from "@/modules/ass/config/syntax";
import {
  syntaxColorAtoms,
  syntaxColorsAtom,
  syntaxUnderlineEndpointsAtom,
} from "@/modules/settings/state/preferences";
/** Related categories share a fieldset, so the list reads as a few short sections instead of one long column. */
const SYNTAX_GROUPS: {
  legend: string;
  keys: SyntaxCategoryKey[];
  withUnderline?: boolean;
}[] = [
  { legend: "Text", keys: ["background", "text", "comment"] },
  {
    legend: "Drawing",
    keys: ["drawingCommand", "drawingX", "drawingY"],
    withUnderline: true,
  },
  { legend: "Tags", keys: ["brace", "slash", "tag", "param", "linebreak"] },
  { legend: "Errors", keys: ["error", "errorBackground"] },
  { legend: "Karaoke", keys: ["karaokeTemplate", "karaokeVariable"] },
];

/** One line per setting: the label on the left, the control and its Reset button on the right. */
const SettingRow = ({
  label,
  control,
  isDefault,
  resetLabel,
  onReset,
}: {
  label: string;
  control: ReactNode;
  isDefault: boolean;
  resetLabel: string;
  onReset: () => void;
}) => (
  <Group justify="space-between" wrap="nowrap" align="center">
    <Text size="sm" style={{ flex: 1, minWidth: 0 }}>
      {label}
    </Text>
    <Group gap="xs" wrap="nowrap" align="center">
      {control}
      <Tooltip label="Restore default" disabled={isDefault}>
        <Button
          variant="subtle"
          disabled={isDefault}
          aria-label={resetLabel}
          onClick={onReset}
        >
          Reset
        </Button>
      </Tooltip>
    </Group>
  </Group>
);

const COLOR_OPTIONS = [
  { value: "default", label: "Theme default" },
  ...MANTINE_COLOR_NAMES.map((name) => ({
    value: name,
    label: name.charAt(0).toUpperCase() + name.slice(1),
  })),
];

const Swatch = ({ color }: { color: SyntaxColor }) => (
  <span
    aria-hidden="true"
    style={{
      display: "inline-block",
      width: 12,
      height: 12,
      borderRadius: 3,
      background:
        color === "default"
          ? "var(--mantine-color-default-border)"
          : `var(--mantine-color-${color}-filled)`,
    }}
  />
);

const SyntaxColorSelect = ({
  category,
}: {
  category: (typeof SYNTAX_CATEGORIES)[number];
}) => {
  const [color, setColor] = useAtom(syntaxColorAtoms[category.key]);
  const isDefault = color === category.defaultColor;
  return (
    <SettingRow
      label={category.label}
      isDefault={isDefault}
      resetLabel={`Reset ${category.label} color`}
      onReset={() => setColor(RESET)}
      control={
        <Select
          aria-label={category.label}
          w={200}
          value={color}
          allowDeselect={false}
          data={COLOR_OPTIONS}
          leftSection={<Swatch color={color} />}
          onChange={(value) => {
            if (COLOR_OPTIONS.some((option) => option.value === value))
              setColor(value as SyntaxColor);
          }}
        />
      }
    />
  );
};

/** Colors for each ASS syntax category. Only Mantine palette colors are offered. */
export const SyntaxColorSettings = () => {
  const [underline, setUnderline] = useAtom(syntaxUnderlineEndpointsAtom);
  const colors = useAtomValue(syntaxColorsAtom);
  const store = useStore();
  const isDefault =
    underline &&
    SYNTAX_CATEGORIES.every(
      ({ key, defaultColor }) => colors[key] === defaultColor,
    );

  const resetAll = () => {
    Object.values(syntaxColorAtoms).forEach((atom) => {
      store.set(atom, RESET);
    });
    store.set(syntaxUnderlineEndpointsAtom, RESET);
  };

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          Pick a palette color for each syntax category.
        </Text>
        <Button variant="subtle" disabled={isDefault} onClick={resetAll}>
          Reset all
        </Button>
      </Group>
      {SYNTAX_GROUPS.map((group) => (
        <Fieldset key={group.legend} legend={group.legend}>
          <Stack gap="xs">
            {SYNTAX_CATEGORIES.filter((category) =>
              group.keys.includes(category.key),
            ).map((category) => (
              <SyntaxColorSelect key={category.key} category={category} />
            ))}
            {group.withUnderline && (
              <SettingRow
                label="Underline spline endpoints"
                isDefault={underline}
                resetLabel="Reset spline endpoint underline"
                onReset={() => setUnderline(RESET)}
                control={
                  <Switch
                    aria-label="Underline spline endpoints"
                    checked={underline}
                    onChange={(event) =>
                      setUnderline(event.currentTarget.checked)
                    }
                  />
                }
              />
            )}
          </Stack>
        </Fieldset>
      ))}
    </Stack>
  );
};
