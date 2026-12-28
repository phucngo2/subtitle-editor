import { Button, Group, Select, Switch, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { editScriptAtom, scriptAtom } from "../../state/script";
import { dialogAtom, selectedIdsAtom } from "../../state/ui";
import {
  applyEffectEdits,
  type EffectEdit,
  type EffectSpec,
} from "../../utils/editor/effects";
import { NumberField } from "../NumberField";
import { DialogContent, DialogFooter, DialogLayout } from "./DialogLayout";
import { ScopeField, useScope } from "./ScopeField";

type EffectChoice = "keep" | "none" | "banner" | "scroll up" | "scroll down";

const EFFECT_OPTIONS: { value: EffectChoice; label: string }[] = [
  { value: "keep", label: "Keep current" },
  { value: "none", label: "None" },
  { value: "banner", label: "Banner" },
  { value: "scroll up", label: "Scroll up" },
  { value: "scroll down", label: "Scroll down" },
];

type Move = { x1: number; y1: number; x2: number; y2: number };

const toNumber = (value: number | string, min = -Infinity) =>
  Math.max(min, Number(value) || 0);

/**
 * Sets the ASS Effect field (Banner, Scroll up/down) and \fad or \move tags on many lines at once.
 * Form state resets each time the modal opens.
 */
export const EffectsDialog = () => {
  const { events } = useAtomValue(scriptAtom);
  const editScript = useSetAtom(editScriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  const scope = useScope(events, selectedIds);

  const [choice, setChoice] = useState<EffectChoice>("keep");
  const [delayMs, setDelayMs] = useState(0);
  const [leftToRight, setLeftToRight] = useState(false);
  const [scrollY1, setScrollY1] = useState(0);
  const [scrollY2, setScrollY2] = useState(0);
  const [setFade, setSetFade] = useState(false);
  const [fadeInMs, setFadeInMs] = useState(200);
  const [fadeOutMs, setFadeOutMs] = useState(200);
  const [setMove, setSetMove] = useState(false);
  const [move, setMoveValue] = useState<Move>({ x1: 0, y1: 0, x2: 0, y2: 0 });

  const affected = scope.ids.size;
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
        return { kind: choice, y1: scrollY1, y2: scrollY2, delayMs };
    }
  };

  const apply = () => {
    const edit: EffectEdit = {
      effect: effectSpec(),
      fade: setFade ? { inMs: fadeInMs, outMs: fadeOutMs } : undefined,
      move: setMove ? move : undefined,
    };
    editScript((s) => ({
      ...s,
      events: applyEffectEdits(s.events, scope.ids, edit),
    }));
    setDialog(null);
  };

  const moveField = (key: keyof Move, label: string) => (
    <NumberField
      label={label}
      value={move[key]}
      onChange={(value) =>
        setMoveValue((current) => ({ ...current, [key]: toNumber(value) }))
      }
      allowDecimal={false}
    />
  );

  return (
    <DialogLayout>
      <DialogContent>
        <Select
          label="Effect field"
          description="Sets the ASS Effect column. Players draw Banner and Scroll themselves."
          data={EFFECT_OPTIONS}
          value={choice}
          allowDeselect={false}
          onChange={(value) => value && setChoice(value as EffectChoice)}
          data-autofocus
        />
        {choice === "banner" && (
          <Group grow align="flex-end">
            <NumberField
              label="Delay"
              description="Milliseconds per pixel moved"
              value={delayMs}
              onChange={(value) => setDelayMs(toNumber(value, 0))}
              suffix=" ms"
              allowDecimal={false}
            />
            <Switch
              label="Left to right"
              checked={leftToRight}
              onChange={(e) => setLeftToRight(e.currentTarget.checked)}
              mb={8}
            />
          </Group>
        )}
        {(choice === "scroll up" || choice === "scroll down") && (
          <Group grow align="flex-start">
            <NumberField
              label="Y1"
              description="Scroll range start"
              value={scrollY1}
              onChange={(value) => setScrollY1(toNumber(value))}
              suffix=" px"
              allowDecimal={false}
            />
            <NumberField
              label="Y2"
              description="Scroll range end"
              value={scrollY2}
              onChange={(value) => setScrollY2(toNumber(value))}
              suffix=" px"
              allowDecimal={false}
            />
            <NumberField
              label="Delay"
              description="ms per pixel"
              value={delayMs}
              onChange={(value) => setDelayMs(toNumber(value, 0))}
              suffix=" ms"
              allowDecimal={false}
            />
          </Group>
        )}

        <Switch
          label="Set fade (\fad)"
          description="Fades the text in and out. 0 for both removes the fade."
          checked={setFade}
          onChange={(e) => setSetFade(e.currentTarget.checked)}
        />
        {setFade && (
          <Group grow>
            <NumberField
              label="Fade in"
              value={fadeInMs}
              onChange={(value) => setFadeInMs(toNumber(value, 0))}
              suffix=" ms"
              allowDecimal={false}
              step={50}
            />
            <NumberField
              label="Fade out"
              value={fadeOutMs}
              onChange={(value) => setFadeOutMs(toNumber(value, 0))}
              suffix=" ms"
              allowDecimal={false}
              step={50}
            />
          </Group>
        )}

        <Switch
          label="Set move (\move)"
          description="Moves the text from one point to another over the line. Coordinates use the script resolution."
          checked={setMove}
          onChange={(e) => setSetMove(e.currentTarget.checked)}
        />
        {setMove && (
          <Group grow>
            {moveField("x1", "From X")}
            {moveField("y1", "From Y")}
            {moveField("x2", "To X")}
            {moveField("y2", "To Y")}
          </Group>
        )}

        <ScopeField {...scope} />
        <Text size="sm" c="dimmed">
          {affected} subtitle(s) will be affected.
        </Text>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={!canApply}>
          Apply
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
