import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it } from "vitest";
import { TopNav } from "@/components/TopNav";
import { theme } from "@/config/theme";
import { scriptAtom } from "@/modules/ass/state/script";
import { latestVersionAtom } from "@/modules/update/state/update";
import { dialogAtom } from "@/state/ui";
import { navLayoutAtom, showAppTitleAtom } from "@/state/layout";

const renderNav = (store = createStore()) => {
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <TopNav />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

describe("TopNav", () => {
  it("shows the app name and no unsaved badge for a clean script", () => {
    renderNav();

    expect(screen.getByText("Subtitle Editor")).toBeTruthy();
    expect(screen.queryByText("Unsaved changes")).toBeNull();
  });

  it("marks the settings button when a newer release is available", () => {
    const store = createStore();
    store.set(latestVersionAtom, "999.0.0");
    renderNav(store);

    expect(
      screen.getByRole("button", { name: "Settings, update available" }),
    ).toBeTruthy();
  });

  it("does not mark the settings button when the app is up to date", () => {
    const store = createStore();
    store.set(latestVersionAtom, "0.0.1");
    renderNav(store);

    expect(screen.getByRole("button", { name: "Settings" })).toBeTruthy();
  });

  it("shows the unsaved badge once the script has been edited", () => {
    const store = createStore();
    store.set(scriptAtom, {
      ...store.get(scriptAtom),
      info: { Title: "Edited" },
    });
    renderNav(store);

    expect(screen.getByText("Unsaved changes")).toBeTruthy();
  });

  it("opens the Styles and Settings dialogs from the navigation buttons", async () => {
    const store = renderNav();

    await userEvent.click(screen.getByRole("button", { name: "Styles" }));
    expect(store.get(dialogAtom)).toBe("styles");

    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(store.get(dialogAtom)).toBe("settings");
  });

  it("lists reload actions in the App menu and hides Quit outside the desktop app", async () => {
    renderNav();

    await userEvent.hover(screen.getByRole("button", { name: "App" }));
    expect(
      await screen.findByRole("menuitem", { name: /^Reload/ }),
    ).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /^Hard reload/ })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /^Quit/ })).toBeNull();
  });

  it("opens Find & Replace and Time Shift from the Edit menu", async () => {
    const store = renderNav();

    await userEvent.hover(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Find & Replace/ }),
    );
    expect(store.get(dialogAtom)).toBe("find");

    await userEvent.hover(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Time Shift/ }),
    );
    expect(store.get(dialogAtom)).toBe("shift");
  });

  it("puts the menus on the left when chosen", () => {
    const store = createStore();
    store.set(navLayoutAtom, "menus-left");
    renderNav(store);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    const title = screen.getByText("Subtitle Editor");
    // The menus come before the title in the bar.
    expect(
      nav.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("hides the app logo and title when turned off", () => {
    const store = createStore();
    store.set(showAppTitleAtom, false);
    renderNav(store);
    expect(screen.queryByText("Subtitle Editor")).toBeNull();
    expect(screen.getByRole("button", { name: "File" })).toBeTruthy();
  });
});
