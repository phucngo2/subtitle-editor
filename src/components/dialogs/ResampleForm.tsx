import { DialogContent, DialogFooter, DialogLayout } from "./DialogLayout";
import {
  Button,
  Checkbox,
  Fieldset,
  Group,
  Radio,
  Stack,
  Text,
} from "@mantine/core";
import { useState } from "react";
import { NumberField } from "../NumberField";
import type { AssScript } from "../../utils/ass/types";
import {
  computeTransform,
  readPlayRes,
  resampleScript,
  type Margins,
  type Resolution,
  type ResampleMode,
} from "../../utils/editor/resample";

type ResampleFormProps = {
  script: AssScript;
  /** Size of the loaded video, or null when no video is loaded. */
  videoResolution: Resolution | null;
  /** Receives the whole rescaled script so the change is one undo step. */
  onApply: (script: AssScript) => void;
  onClose: () => void;
};

const MODES: { value: ResampleMode; label: string; description: string }[] = [
  {
    value: "stretch",
    label: "Stretch",
    description: "Scales each axis independently to the destination size.",
  },
  {
    value: "addBorders",
    label: "Add borders",
    description:
      "Keeps the aspect ratio and centres the frame, adding borders.",
  },
  {
    value: "removeBorders",
    label: "Remove borders",
    description: "Keeps the aspect ratio and crops the overflow.",
  },
  {
    value: "manual",
    label: "Manual",
    description:
      "Stretches to the destination, then applies the margin offsets.",
  },
];

const ZERO_OFFSETS: Margins = { left: 0, right: 0, top: 0, bottom: 0 };

const toNumber = (value: string | number) => Math.max(0, Number(value) || 0);

/** Form state lives here so it resets each time the modal opens. */
export const ResampleForm = ({
  script,
  videoResolution,
  onApply,
  onClose,
}: ResampleFormProps) => {
  const scriptRes = readPlayRes(script);
  const [source, setSource] = useState<Resolution>(scriptRes);
  const [target, setTarget] = useState<Resolution>(
    videoResolution ?? scriptRes,
  );
  const [mode, setMode] = useState<ResampleMode>("addBorders");
  const [offsets, setOffsets] = useState<Margins>(ZERO_OFFSETS);
  const [symmetrical, setSymmetrical] = useState(true);

  const valid = source.x > 0 && source.y > 0 && target.x > 0 && target.y > 0;
  const transform = valid
    ? computeTransform({ source, target, mode, manualOffsets: offsets })
    : null;
  const isIdentity =
    transform !== null &&
    target.x === scriptRes.x &&
    target.y === scriptRes.y &&
    transform.scaleX === 1 &&
    transform.scaleY === 1 &&
    Object.values(transform.offsets).every((v) => v === 0);
  const canApply = valid && !isIdentity;

  const setOffset = (side: keyof Margins, value: number) => {
    setOffsets((prev) => {
      const next = { ...prev, [side]: value };
      if (symmetrical) {
        if (side === "left" || side === "right") next.left = next.right = value;
        else next.top = next.bottom = value;
      }
      return next;
    });
  };

  const apply = () => {
    onApply(
      resampleScript(script, {
        source,
        target,
        mode,
        manualOffsets: offsets,
      }),
    );
    onClose();
  };

  const manual = mode === "manual";

  return (
    <DialogLayout>
      <DialogContent>
        <Fieldset legend="Source resolution">
          <Group gap="xs" wrap="nowrap" align="flex-end">
            <NumberField
              aria-label="Source width"
              value={source.x}
              onChange={(value) => setSource({ ...source, x: toNumber(value) })}
              allowDecimal={false}
              min={1}
              suffix=" px"
              style={{ flex: 1 }}
            />
            <Text size="sm" pb={6}>
              ×
            </Text>
            <NumberField
              aria-label="Source height"
              value={source.y}
              onChange={(value) => setSource({ ...source, y: toNumber(value) })}
              allowDecimal={false}
              min={1}
              suffix=" px"
              style={{ flex: 1 }}
            />
            <Button variant="default" onClick={() => setSource(scriptRes)}>
              From script
            </Button>
          </Group>
        </Fieldset>

        <Fieldset legend="Destination resolution">
          <Group gap="xs" wrap="nowrap" align="flex-end">
            <NumberField
              aria-label="Destination width"
              value={target.x}
              onChange={(value) => setTarget({ ...target, x: toNumber(value) })}
              allowDecimal={false}
              min={1}
              suffix=" px"
              style={{ flex: 1 }}
            />
            <Text size="sm" pb={6}>
              ×
            </Text>
            <NumberField
              aria-label="Destination height"
              value={target.y}
              onChange={(value) => setTarget({ ...target, y: toNumber(value) })}
              allowDecimal={false}
              min={1}
              suffix=" px"
              style={{ flex: 1 }}
            />
            <Button
              variant="default"
              disabled={!videoResolution}
              onClick={() => videoResolution && setTarget(videoResolution)}
            >
              From video
            </Button>
          </Group>
        </Fieldset>

        <Fieldset legend="Aspect ratio handling">
          <Radio.Group
            value={mode}
            onChange={(value) => setMode(value as ResampleMode)}
          >
            <Stack gap="xs">
              {MODES.map((option) => (
                <Radio
                  key={option.value}
                  value={option.value}
                  label={option.label}
                  description={option.description}
                />
              ))}
            </Stack>
          </Radio.Group>
        </Fieldset>

        <Fieldset legend="Margin offset">
          <Stack gap="xs" align="center">
            <NumberField
              aria-label="Top offset"
              value={offsets.top}
              onChange={(value) => setOffset("top", Number(value) || 0)}
              allowDecimal={false}
              suffix=" px"
              disabled={!manual}
              w={120}
            />
            <Group gap="xs" wrap="nowrap" justify="center">
              <NumberField
                aria-label="Left offset"
                value={offsets.left}
                onChange={(value) => setOffset("left", Number(value) || 0)}
                allowDecimal={false}
                suffix=" px"
                disabled={!manual}
                w={120}
              />
              <Checkbox
                label="Symmetrical"
                checked={symmetrical}
                disabled={!manual}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSymmetrical(checked);
                  if (checked) {
                    setOffsets((prev) => ({
                      ...prev,
                      right: prev.left,
                      bottom: prev.top,
                    }));
                  }
                }}
              />
              <NumberField
                aria-label="Right offset"
                value={offsets.right}
                onChange={(value) => setOffset("right", Number(value) || 0)}
                allowDecimal={false}
                suffix=" px"
                disabled={!manual}
                w={120}
              />
            </Group>
            <NumberField
              aria-label="Bottom offset"
              value={offsets.bottom}
              onChange={(value) => setOffset("bottom", Number(value) || 0)}
              allowDecimal={false}
              suffix=" px"
              disabled={!manual}
              w={120}
            />
          </Stack>
        </Fieldset>

        {transform && (
          <Text size="sm" c="dimmed">
            Scale {transform.scaleX.toFixed(3)} × {transform.scaleY.toFixed(3)}.
            Offsets: left {round(transform.offsets.left)}, right{" "}
            {round(transform.offsets.right)}, top {round(transform.offsets.top)}
            , bottom {round(transform.offsets.bottom)} px.
          </Text>
        )}
      </DialogContent>

      <DialogFooter>
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={!canApply}>
          Apply
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};

const round = (value: number) => Math.round(value * 100) / 100;
