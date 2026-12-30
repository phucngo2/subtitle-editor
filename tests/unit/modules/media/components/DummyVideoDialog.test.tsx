import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { DummyVideoDialog } from "@/modules/media/components/DummyVideoDialog";
import { createSilentWav } from "@/modules/media/utils/media";
import {
  dummyVideoAtom,
  pendingMediaFileAtom,
} from "@/modules/media/state/media";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";

vi.mock("@/modules/media/utils/media", () => ({
  createSilentWav: vi.fn(() => new Blob(["wav"], { type: "audio/wav" })),
}));

const seedStore = (lastEndMs = 0) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events:
      lastEndMs > 0
        ? [createSubtitleItem({ start: 0, end: lastEndMs, text: "End" })]
        : [],
  });
  store.set(dialogAtom, "dummyVideo");
  return store;
};

const renderDialog = (store = seedStore()) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <DummyVideoDialog />
      </MantineProvider>
    </Provider>,
  );

beforeAll(() => {
  // Mantine's Combobox calls scrollIntoView, which jsdom does not implement.
  Element.prototype.scrollIntoView = vi.fn();
});

const field = (name: string) =>
  screen.getByLabelText(name, { selector: "input" }) as HTMLInputElement;

const openButton = () => screen.getByRole("button", { name: "Open" });

describe("DummyVideoDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with the script's play resolution and a 30 minute length", () => {
    renderDialog();

    expect(field("Width").value).toBe("1920");
    expect(field("Height").value).toBe("1080");
    expect(field("Length").value).toBe("0:30:00.000");
    expect(field("Resolution preset").value).toBe("1920 × 1080 (Full HD)");
  });

  it("extends the default length to cover the last line, capped at 2 hours", () => {
    renderDialog(seedStore(9_000_000));

    expect(field("Length").value).toBe("2:00:00.000");
  });

  it("fills width and height from a resolution preset", async () => {
    renderDialog();

    await userEvent.click(field("Resolution preset"));
    await userEvent.click(
      screen.getByRole("option", { name: "640 × 480 (SD 4:3)" }),
    );

    expect(field("Width").value).toBe("640");
    expect(field("Height").value).toBe("480");
  });

  it("opens a dummy video with the typed size, length and color", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.clear(field("Width"));
    await userEvent.type(field("Width"), "1000");
    await userEvent.clear(field("Length"));
    await userEvent.type(field("Length"), "0:01:30");
    await userEvent.clear(field("Color"));
    await userEvent.type(field("Color"), "#ff0000");
    await userEvent.click(openButton());

    expect(createSilentWav).toHaveBeenCalledWith(90_000);
    const dummy = store.get(dummyVideoAtom);
    expect(dummy).toMatchObject({
      width: 1000,
      height: 1080,
      color: "#ff0000",
      file: { name: "Dummy video.wav", type: "audio/wav" },
    });
    expect(store.get(pendingMediaFileAtom)).toBe(dummy?.file);
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("blocks Open and explains an unreadable length", async () => {
    renderDialog();

    await userEvent.clear(field("Length"));
    await userEvent.type(field("Length"), "soon");

    expect(screen.getByText("Enter a length such as 0:30:00.00.")).toBeTruthy();
    expect((openButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("blocks Open for lengths over 2 hours", async () => {
    renderDialog();

    await userEvent.clear(field("Length"));
    await userEvent.type(field("Length"), "2:00:01");

    expect(
      screen.getByText("Dummy videos can be up to 2 hours long."),
    ).toBeTruthy();
    expect((openButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("blocks Open when the width is cleared", async () => {
    renderDialog();

    await userEvent.clear(field("Width"));

    expect((openButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("closes without creating a dummy video when cancelled", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.get(dummyVideoAtom)).toBeNull();
    expect(store.get(dialogAtom)).toBeNull();
  });
});
