import { Button, Fieldset, Group, Stack, Text, Tooltip } from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useState } from "react";
import {
  HOTKEY_CATEGORIES,
  HOTKEYS,
  type HotkeyId,
} from "../../../config/hotkeys";
import {
  hotkeyBindingsAtom,
  hotkeyCapturingAtom,
  hotkeyOverridesAtom,
} from "../../../state/hotkeys";
import {
  eventToBinding,
  findActionForBinding,
  findHotkeyConflict,
  formatBinding,
} from "../../../utils/hotkeys";

type Capture = { id: HotkeyId; index: number };

/** Lets users remap each shortcut. Overrides are saved locally and defaults can be restored. */
export const HotkeySettings = () => {
  const bindings = useAtomValue(hotkeyBindingsAtom);
  const [overrides, setOverrides] = useAtom(hotkeyOverridesAtom);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const setCapturing = useSetAtom(hotkeyCapturingAtom);

  useEffect(() => {
    setCapturing(capture !== null);
  }, [capture, setCapturing]);

  useEffect(() => () => setCapturing(false), [setCapturing]);

  // Capture runs in the capture phase so the key press reaches only this listener, not the editor shortcuts.
  useEffect(() => {
    if (!capture) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setCapture(null);
        setError(null);
        return;
      }
      const binding = eventToBinding(e);
      // Modifier keys alone are not a shortcut, so wait for the main key.
      if (!binding) return;
      const current = bindings[capture.id];
      const owner = findActionForBinding(bindings, binding);
      if (owner && owner !== capture.id) {
        setError(
          `${formatBinding(binding)} is already used by ${findHotkeyConflict(bindings, binding)}`,
        );
        return;
      }
      if (current[capture.index] !== binding) {
        const keys = [...current];
        keys[capture.index] = binding;
        setOverrides({ ...overrides, [capture.id]: keys });
      }
      setCapture(null);
      setError(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capture, bindings, overrides, setOverrides]);

  const resetOne = (id: HotkeyId) => {
    const next = { ...overrides };
    delete next[id];
    setOverrides(next);
  };

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          Click a shortcut, then press the new keys. Esc cancels.
        </Text>
        <Button
          size="compact-sm"
          variant="subtle"
          disabled={Object.keys(overrides).length === 0}
          onClick={() => setOverrides({})}
        >
          Reset all
        </Button>
      </Group>
      {error && (
        <Text size="sm" c="red" role="alert">
          {error}
        </Text>
      )}
      {HOTKEY_CATEGORIES.map((category) => {
        const defs = HOTKEYS.filter((def) => def.category === category);
        if (defs.length === 0) return null;
        return (
          <Fieldset key={category} legend={category}>
            <Stack gap="xs">
              {defs.map((def) => {
                const id = def.id as HotkeyId;
                const keys = bindings[id];
                return (
                  <Group
                    key={id}
                    justify="space-between"
                    wrap="nowrap"
                    align="center"
                  >
                    <Text size="sm" style={{ flex: 1, minWidth: 0 }}>
                      {def.label}
                    </Text>
                    <Group gap="xs" wrap="nowrap" align="center">
                      <Stack gap={4} align="flex-end">
                        {keys.map((key, index) => {
                          const isCapturing =
                            capture?.id === id && capture.index === index;
                          return (
                            <Button
                              key={`${key}-${index}`}
                              size="compact-sm"
                              variant={isCapturing ? "filled" : "default"}
                              aria-label={`${def.label} shortcut ${index + 1}`}
                              onClick={() => {
                                setError(null);
                                setCapture({ id, index });
                              }}
                            >
                              {isCapturing ? "Press keys…" : formatBinding(key)}
                            </Button>
                          );
                        })}
                      </Stack>
                      <Tooltip
                        label="Restore default"
                        disabled={!overrides[id]}
                      >
                        <Button
                          size="compact-sm"
                          variant="subtle"
                          disabled={!overrides[id]}
                          onClick={() => resetOne(id)}
                        >
                          Reset
                        </Button>
                      </Tooltip>
                    </Group>
                  </Group>
                );
              })}
            </Stack>
          </Fieldset>
        );
      })}
    </Stack>
  );
};
