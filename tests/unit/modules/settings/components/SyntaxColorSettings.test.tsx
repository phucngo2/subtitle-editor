import { MantineProvider } from "@mantine/core";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider, createStore } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import { SyntaxColorSettings } from "@/modules/settings/components/SyntaxColorSettings";
import { theme } from "@/config/theme";
import {
  syntaxColorAtoms,
  syntaxUnderlineEndpointsAtom,
} from "@/modules/settings/state/preferences";

const renderSettings = () => {
  const store = createStore();
  render(
    <MantineProvider theme={theme}>
      <Provider store={store}>
        <SyntaxColorSettings />
      </Provider>
    </MantineProvider>,
  );
  return store;
};

beforeEach(() => {
  localStorage.clear();
});

const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

describe("SyntaxColorSettings reset", () => {
  it("restores one color with its row Reset button", async () => {
    const store = renderSettings();
    act(() => store.set(syntaxColorAtoms.tag, "cyan"));

    expect(button("Reset Tags color").disabled).toBe(false);
    await userEvent.click(button("Reset Tags color"));

    expect(store.get(syntaxColorAtoms.tag)).toBe("gray");
    expect(button("Reset Tags color").disabled).toBe(true);
  });

  it("Reset all restores every color and the underline switch", async () => {
    const store = renderSettings();
    store.set(syntaxColorAtoms.error, "orange");
    store.set(syntaxUnderlineEndpointsAtom, false);

    await userEvent.click(button("Reset all"));

    expect(store.get(syntaxColorAtoms.error)).toBe("red");
    expect(store.get(syntaxUnderlineEndpointsAtom)).toBe(true);
    expect(button("Reset all").disabled).toBe(true);
    expect(button("Reset spline endpoint underline").disabled).toBe(true);
  });
});
