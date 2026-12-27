import { Button, Group, Select, Stack, Switch, Text } from "@mantine/core";
import { useState } from "react";
import type { SubtitleItem } from "../../utils/ass/types";
import {
  applyEffectEdits,
  type EffectEdit,
  type EffectSpec,
} from "../../utils/editor/effects";
import { NumberField } from "../NumberField";
import { ScopeField, useScope } from "./ScopeField";

type EffectChoice = "keep" | "none" | "banner" | "scroll up" | "scroll down";

const EFFECT_OPTIONS: { value: EffectChoice; label: string }[] = [
  { value: "keep", label: "Keep current" },
  { value: "none", label: "None" },
  { value: "banner", label: "Banner" },
  { value: "scroll up", label: "Scroll up" },
  { value: "scroll down", label: "Scroll down" },
];

type EffectsFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  /** Receives the whole new list so the change is one undo step. */
  onApply: (events: SubtitleItem[]) => void;
  onClose: () => void;
};

/** Form state lives here so it resets each time the modal opens. */
export const EffectsForm = ({
  events,
  selectedIds,
  onApply,
  onClose,
}: EffectsFormProps) => {
  const [choice, setChoice] = useState<EffectChoice>("keep");
  const [delayMs, setDelayMs] = useState(0);
  const [leftToRight, setLeftToRight] = useState(false);
  const [y1, setY1] = useState(0);
  const [y2, setY2] = useState(0);
  const [setFade, setSetFade] = useState(false);
  const [fadeInMs, setFadeInMs] = useState(0);
  const [fadeOutMs, setFadeOutMs] = useState(0);
  const [setMove, setSetMove] = useState(false);
  const [x1, setX1] = useState(0);
  const [moveY1, setMoveY1] = useState(0);
  const [x2, setX2] = useState(0);
  const [moveY2, setMoveY2] = useState(0);

  const scopeField = useScope(events, selectedIds);
  const ids = scopeField.ids;
  const affected = ids.size;
  const canApply = affected > 0 && (choice !== "keep" || setFade || setMove);

  const effectSpec = (): EffectSpec | undefined => {
    switch (choice) {
      case "keep":
        return undefined;
      case "none":
        return { kind: "none" };
      case "banner":
        return { kind: "banner", delayMs, leftToRight };
      case "scroll up":
      case "scroll down":
        return { kind: choice, y1, y2, delayMs };
    }
  };

  const apply = () => {
    const edit: EffectEdit = {
      effect: effectSpec(),
      fade: setFade ? { inMs: fadeInMs, outMs: fadeOutMs } : undefined,
      move: setMove ? { x1, y1: moveY1, x2, y2: moveY2 } : undefined,
    };
    onApply(applyEffectEdits(events, ids, edit));
    onClose();
  };

  return (
    <Stack gap="md">
      <Select
        label="Effect field"
        description="Sets the ASS Effect column. Banner and scroll effects are drawn by the renderer."
        data={EFFECT_OPTIONS}
        value={choice}
        allowDeselect={false}
        onChange={(value) => value && setChoice(value as EffectChoice)}
      />
      {choice === "banner" && (
        <Group grow align="flex-start">
          <NumberField
            label="Delay"
            description="Milliseconds per pixel of scroll."
            value={delayMs}
            onChange={(value) => setDelayMs(Math.max(0, Number(value) || 0))}
            suffix=" ms"
            allowDecimal={false}
          />
          <Switch
            mt="xl"
            label="Left to right"
            checked={leftToRight}
            onChange={(e) => setLeftToRight(e.currentTarget.checked)}
          />
        </Group>
      )}
      {(choice === "scroll up" || choice === "scroll down") && (
        <Group grow align="flex-start">
          <NumberField
            label="Y1"
            description="Start of the scroll range, in pixels."
            value={y1}
            onChange={(value) => setY1(Number(value) || 0)}
            suffix=" px"
            allowDecimal={false}
          />
          <NumberField
            label="Y2"
            description="End of the scroll range, in pixels."
            value={y2}
            onChange={(value) => setY2(Number(value) || 0)}
            suffix=" px"
            allowDecimal={false}
          />
          <NumberField
            label="Delay"
            description="Milliseconds per pixel of scroll."
            value={delayMs}
            onChange={(value) => setDelayMs(Math.max(0, Number(value) || 0))}
            suffix=" ms"
            allowDecimal={false}
          />
        </Group>
      )}

      <Switch
        label="Set fade (\fad)"
        description="Fades the text in and out. Zero for both removes the fade."
        checked={setFade}
        onChange={(e) => setSetFade(e.currentTarget.checked)}
      />
      {setFade && (
        <Group grow align="flex-start">
          <NumberField
            label="Fade in"
            value={fadeInMs}
            onChange={(value) => setFadeInMs(Math.max(0, Number(value) || 0))}
            suffix=" ms"
            allowDecimal={false}
          />
          <NumberField
            label="Fade out"
            value={fadeOutMs}
            onChange={(value) => setFadeOutMs(Math.max(0, Number(value) || 0))}
            suffix=" ms"
            allowDecimal={false}
          />
        </Group>
      )}

      <Switch
        label="Set move (\move)"
        description="Moves the text from one position to another. Coordinates use the script's PlayRes size."
        checked={setMove}
        onChange={(e) => setSetMove(e.currentTarget.checked)}
      />
      {setMove && (
        <Group grow align="flex-start">
          <NumberField
            label="From X"
            value={x1}
            onChange={(value) => setX1(Number(value) || 0)}
            allowDecimal={false}
          />
          <NumberField
            label="From Y"
            value={moveY1}
            onChange={(value) => setMoveY1(Number(value) || 0)}
            allowDecimal={false}
          />
          <NumberField
            label="To X"
            value={x2}
            onChange={(value) => setX2(Number(value) || 0)}
            allowDecimal={false}
          />
          <NumberField
            label="To Y"
            value={moveY2}
            onChange={(value) => setMoveY2(Number(value) || 0)}
            allowDecimal={false}
          />
        </Group>
      )}

      <ScopeField {...scopeField} />
      <Text size="sm" c="dimmed">
        {affected} subtitle(s) will be affected.
      </Text>
      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={!canApply}>
          Apply
        </Button>
      </Group>
    </Stack>
  );
};
