import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { ScriptPropertiesDialog } from "@/modules/ass/components/ScriptPropertiesDialog";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";

const seedStore = () => {
  const store = createStore();
  const base = createEmptyScript();
  store.set(scriptAtom, {
    ...base,
    info: {
      ...base.info,
      Title: "Demo",
      PlayResX: "1280",
      PlayResY: "720",
      "Custom Key": "kept",
    },
  });
  store.set(dialogAtom, "scriptProperties");
  return store;
};

const renderDialog = (store = seedStore()) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <ScriptPropertiesDialog />
      </MantineProvider>
    </Provider>,
  );

const field = (name: string) =>
  screen.getByLabelText(name, { selector: "input" }) as HTMLInputElement;

describe("ScriptPropertiesDialog", () => {
  beforeAll(() => {
    // Mantine's Combobox calls scrollIntoView, which jsdom does not implement.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("shows the current script info", () => {
    renderDialog();

    expect(field("Title").value).toBe("Demo");
    expect(field("Resolution X").value).toBe("1280");
    expect(field("Resolution Y").value).toBe("720");
    expect(field("Original script").value).toBe("");
    expect(field("YCbCr matrix").value).toBe("None - use the video's matrix");
  });

  it("writes edited fields back to the script and keeps unlisted keys", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.clear(field("Title"));
    await userEvent.type(field("Title"), "Episode 2");
    await userEvent.clear(field("Resolution Y"));
    await userEvent.type(field("Resolution Y"), "1080");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    const { info } = store.get(scriptAtom);
    expect(info.Title).toBe("Episode 2");
    expect(info.PlayResY).toBe("1080");
    expect(info.PlayResX).toBe("1280");
    expect(info["Custom Key"]).toBe("kept");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("removes a key when its field is left empty", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.clear(field("Title"));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect("Title" in store.get(scriptAtom).info).toBe(false);
  });

  it("saves the YCbCr matrix chosen in the select", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(field("YCbCr matrix"));
    await userEvent.click(
      screen.getByRole("option", { name: "TV.709 - BT.709, limited range" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(store.get(scriptAtom).info["YCbCr Matrix"]).toBe("TV.709");
  });

  it("sets the wrap style and the border scaling switch", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(
      screen.getByLabelText("Wrap style", { selector: "input" }),
    );
    await userEvent.click(
      screen.getByRole("option", { name: "2 - No word wrapping" }),
    );
    await userEvent.click(screen.getByLabelText("Scale border and shadow"));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    const { info } = store.get(scriptAtom);
    expect(info.WrapStyle).toBe("2");
    expect(info.ScaledBorderAndShadow).toBe("no");
  });

  it("discards edits when cancelled", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.clear(field("Title"));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.get(scriptAtom).info.Title).toBe("Demo");
    expect(store.get(dialogAtom)).toBeNull();
  });
});
