import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import { theme } from "@/config/theme";
import { AutosaveRecovery } from "@/modules/ass/components/AutosaveRecovery";
import { scriptAtom } from "@/modules/ass/state/script";
import { AUTOSAVE_KEY, readAutosave } from "@/modules/ass/utils/autosave";

const VALID_ASS = [
  "[Script Info]",
  "Title: Recovered",
  "",
  "[Events]",
  "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Hello",
].join("\n");

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};

const CORRUPT_ENTRIES: Record<string, string> = {
  "truncated JSON": `{"savedAt":1,"ass":"[Events`,
  "JSON null": "null",
  "JSON array": "[1,2,3]",
  "bare number": "42",
  "ass is not a string": JSON.stringify({ savedAt: 1, ass: 42 }),
  "ass is missing": JSON.stringify({ savedAt: 1 }),
  "ass is invalid ASS": JSON.stringify({
    savedAt: 1,
    ass: [
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      "Dialogue: 0,not-a-time,0:00:02.00,Default,,0,0,0,,x",
    ].join("\n"),
  }),
  "savedAt is missing": JSON.stringify({ ass: VALID_ASS }),
  "savedAt is not a number": JSON.stringify({
    savedAt: "yesterday",
    ass: VALID_ASS,
  }),
};

const renderRecovery = () => {
  const store = createStore();
  render(
    <MantineProvider theme={theme} env="test">
      <Provider store={store}>
        <AutosaveRecovery />
      </Provider>
    </MantineProvider>,
  );
  return store;
};

beforeEach(() => localStorage.clear());

describe("readAutosave with corrupt entries", () => {
  it.each(Object.entries(CORRUPT_ENTRIES))(
    "returns null for %s",
    (_name, raw) => {
      const storage = memoryStorage();
      storage.setItem(AUTOSAVE_KEY, raw);
      expect(readAutosave(storage)).toBeNull();
    },
  );

  it("returns the script and timestamp for a valid entry", () => {
    const storage = memoryStorage();
    storage.setItem(
      AUTOSAVE_KEY,
      JSON.stringify({ savedAt: 5, ass: VALID_ASS }),
    );
    const record = readAutosave(storage);
    expect(record?.savedAt).toBe(5);
    expect(record?.script.info.Title).toBe("Recovered");
  });
});

describe("AutosaveRecovery with corrupt entries", () => {
  it.each(Object.entries(CORRUPT_ENTRIES))(
    "does not offer to restore %s",
    (_name, raw) => {
      localStorage.setItem(AUTOSAVE_KEY, raw);
      renderRecovery();
      expect(screen.queryByText("Recover unsaved work?")).toBeNull();
    },
  );

  it("offers a valid autosave and restores it into the editor", async () => {
    localStorage.setItem(
      AUTOSAVE_KEY,
      JSON.stringify({ savedAt: Date.UTC(2024, 0, 1), ass: VALID_ASS }),
    );
    const store = renderRecovery();
    expect(await screen.findByText("Recover unsaved work?")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Restore" }));

    expect(store.get(scriptAtom).info.Title).toBe("Recovered");
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();
  });
});
