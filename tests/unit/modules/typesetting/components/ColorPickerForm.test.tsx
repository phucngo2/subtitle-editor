import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { ColorPickerForm } from "@/modules/typesetting/components/ColorPickerForm";
import { recentColorsAtom } from "@/modules/typesetting/state/colorPicker";
import { notify } from "@/helpers/notify";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const writeText = vi.fn<(value: string) => Promise<void>>();

const renderForm = (
  props: Partial<{
    initialColor: string | null;
    onPickFromVideo: () => void;
    onClose: () => void;
  }> = {},
  store = createStore(),
) => {
  const onPickFromVideo = props.onPickFromVideo ?? vi.fn();
  const onClose = props.onClose ?? vi.fn();
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <ColorPickerForm
          initialColor={props.initialColor ?? "#FF8000"}
          onPickFromVideo={onPickFromVideo}
          onClose={onClose}
        />
      </MantineProvider>
    </Provider>,
  );
  return { store, onPickFromVideo, onClose };
};

const field = (name: string) =>
  screen.getByRole("textbox", { name }) as HTMLInputElement;

const htmlHex = () => field("HTML hex");
const assColor = () => field("ASS color");

beforeEach(() => {
  localStorage.clear();
  vi.mocked(notify).mockClear();
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
});

describe("ColorPickerForm", () => {
  it("shows the initial color in every field", () => {
    renderForm({ initialColor: "#FF8000" });

    expect(field("R").value).toBe("255");
    expect(field("G").value).toBe("128");
    expect(field("B").value).toBe("0");
    expect(htmlHex().value).toBe("#FF8000");
    expect(assColor().value).toBe("&H000080FF&");
    expect(field("H").value).toBe("30°");
  });

  it("falls back to white when the initial color is missing or invalid", () => {
    renderForm({ initialColor: "not-a-color" });

    expect(htmlHex().value).toBe("#FFFFFF");
    expect(field("R").value).toBe("255");
    expect(field("G").value).toBe("255");
    expect(field("B").value).toBe("255");
  });

  it("updates the hex and ASS fields when an RGB channel is edited", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.clear(field("R"));
    await userEvent.type(field("R"), "0");

    expect(htmlHex().value).toBe("#008000");
    expect(assColor().value).toBe("&H00008000&");
  });

  it("updates the RGB fields when a valid hex value is typed", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.clear(htmlHex());
    await userEvent.type(htmlHex(), "#00ff00");

    expect(field("R").value).toBe("0");
    expect(field("G").value).toBe("255");
    expect(field("B").value).toBe("0");
    expect(assColor().value).toBe("&H0000FF00&");
  });

  it("keeps a partial hex draft and shows an error until it is valid", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.clear(htmlHex());
    await userEvent.type(htmlHex(), "#12");

    expect(htmlHex().value).toBe("#12");
    expect(screen.getByText("Use #RRGGBB")).toBeTruthy();
    expect(field("R").value).toBe("255");

    await userEvent.type(htmlHex(), "3456");
    expect(screen.queryByText("Use #RRGGBB")).toBeNull();
    expect(field("R").value).toBe("18");
  });

  it("shows no hex error when the hex field is empty", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.clear(htmlHex());

    expect(htmlHex().value).toBe("");
    expect(screen.queryByText("Use #RRGGBB")).toBeNull();
  });

  it("updates the color from a valid ASS color and rejects malformed ones", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.clear(assColor());
    await userEvent.type(assColor(), "&H0000FF");

    expect(htmlHex().value).toBe("#FF0000");
    expect(screen.queryByText("Use &HBBGGRR&")).toBeNull();

    await userEvent.clear(assColor());
    await userEvent.type(assColor(), "&HZZ");
    expect(screen.getByText("Use &HBBGGRR&")).toBeTruthy();
    expect(htmlHex().value).toBe("#FF0000");
  });

  it("keeps the ASS text exactly as typed without appending a trailing &", async () => {
    renderForm({ initialColor: "#FF8000" });
    const user = userEvent.setup();

    await user.clear(assColor());
    await user.type(assColor(), "&H00FF00");

    expect(assColor().value).toBe("&H00FF00");
    expect(field("G").value).toBe("255");
    expect(htmlHex().value).toBe("#00FF00");
  });

  it("keeps the HEX text as typed and updates the ASS field once it is valid", async () => {
    renderForm({ initialColor: "#FF8000" });
    const user = userEvent.setup();

    await user.clear(htmlHex());
    await user.type(htmlHex(), "#0000");

    expect(htmlHex().value).toBe("#0000");
    expect(assColor().value).toBe("&H000080FF&");

    await user.type(htmlHex(), "FF");

    expect(htmlHex().value).toBe("#0000FF");
    expect(assColor().value).toBe("&H00FF0000&");
  });

  it("drops to black when lightness is set to 0", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.clear(field("L"));
    await userEvent.type(field("L"), "0");

    expect(htmlHex().value).toBe("#000000");
  });

  it("changes the hue while keeping full saturation and 50% lightness", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.clear(field("H"));
    await userEvent.type(field("H"), "120");

    expect(htmlHex().value).toBe("#00FF00");
  });

  it("copies the HTML hex, notifies, and lists it as a recent color", async () => {
    const { store } = renderForm({ initialColor: "#FF8000" });

    await userEvent.click(screen.getAllByRole("button", { name: "Copy" })[0]);

    expect(writeText).toHaveBeenCalledWith("#FF8000");
    expect(notify).toHaveBeenCalledWith("Copied #FF8000");
    expect(store.get(recentColorsAtom)).toEqual(["#FF8000"]);
    expect(
      screen.getByRole("button", { name: "Use recent color #FF8000" }),
    ).toBeTruthy();
  });

  it("copies the ASS color in its own format", async () => {
    renderForm({ initialColor: "#FF8000" });

    await userEvent.click(screen.getAllByRole("button", { name: "Copy" })[1]);

    expect(writeText).toHaveBeenCalledWith("&H000080FF&");
    expect(notify).toHaveBeenCalledWith("Copied &H000080FF&");
  });

  it("reports a clipboard failure without recording a recent color", async () => {
    writeText.mockRejectedValueOnce(new Error("denied"));
    const { store } = renderForm({ initialColor: "#FF8000" });

    await userEvent.click(screen.getAllByRole("button", { name: "Copy" })[0]);

    expect(notify).toHaveBeenCalledWith("Could not write to the clipboard.");
    expect(store.get(recentColorsAtom)).toEqual([]);
    expect(screen.queryByText("Recent colors")).toBeNull();
  });

  it("keeps recent colors newest first without duplicates", async () => {
    const store = createStore();
    store.set(recentColorsAtom, ["#0000FF", "#00FF00"]);
    renderForm({ initialColor: "#00FF00" }, store);

    await userEvent.click(screen.getAllByRole("button", { name: "Copy" })[0]);

    expect(store.get(recentColorsAtom)).toEqual(["#00FF00", "#0000FF"]);
  });

  it("restores a recent color when its swatch is clicked", async () => {
    const store = createStore();
    store.set(recentColorsAtom, ["#0000FF"]);
    renderForm({ initialColor: "#FF8000" }, store);

    await userEvent.click(
      screen.getByRole("button", { name: "Use recent color #0000FF" }),
    );

    expect(htmlHex().value).toBe("#0000FF");
    expect(field("B").value).toBe("255");
  });

  it("calls onPickFromVideo and onClose from the footer buttons", async () => {
    const { onPickFromVideo, onClose } = renderForm();

    await userEvent.click(
      screen.getByRole("button", { name: "Pick from video" }),
    );
    expect(onPickFromVideo).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
