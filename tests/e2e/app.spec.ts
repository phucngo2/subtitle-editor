import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const SCHEMES = ["light", "dark"] as const;

const expectNoAxeViolations = async (page: Page, include?: string) => {
  let builder = new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
  ]);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  const summary = violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.help}`,
  );
  expect(summary).toEqual([]);
};

const openApp = async (page: Page) => {
  await page.goto("/");
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
};

const expectNoHorizontalOverflow = async (page: Page) => {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
};

test.describe("layout", () => {
  test("main editor renders without horizontal overflow", async ({ page }) => {
    await openApp(page);
    await expectNoHorizontalOverflow(page);
  });

  test("main editor matches its layout snapshot", async ({
    page,
  }, testInfo) => {
    await openApp(page);
    await expect(page).toHaveScreenshot(`editor-${testInfo.project.name}.png`, {
      maxDiffPixelRatio: 0.02,
      animations: "disabled",
    });
  });

  for (const scheme of SCHEMES) {
    test(`main editor has no axe violations in ${scheme} theme`, async ({
      page,
    }) => {
      await page.addInitScript((value) => {
        window.localStorage.setItem("mantine-color-scheme-value", value);
      }, scheme);
      await openApp(page);
      await expectNoAxeViolations(page);
    });
  }
});

test.describe("settings", () => {
  test("settings dialog lists sections and switches between them", async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const sections = dialog.getByRole("navigation", {
      name: "Settings sections",
    });
    await expect(
      sections.getByText("Appearance", { exact: true }),
    ).toBeVisible();
    await sections.getByText("Backup & recovery", { exact: true }).click();
    await expect(sections.locator('button[data-active="true"]')).toContainText(
      "Backup & recovery",
    );
    await expectNoHorizontalOverflow(page);
  });

  test("settings dialog has no axe violations", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // Axe measures contrast against the fade-in; wait until the dialog is fully opaque.
    await expect(dialog).toHaveCSS("opacity", "1");
    await expectNoAxeViolations(page, '[role="dialog"]');
  });
});

test.describe("themes", () => {
  for (const scheme of SCHEMES) {
    test(`applies ${scheme} color scheme`, async ({ page }) => {
      await page.addInitScript((value) => {
        window.localStorage.setItem("mantine-color-scheme-value", value);
      }, scheme);
      await openApp(page);
      await expect(page.locator("html")).toHaveAttribute(
        "data-mantine-color-scheme",
        scheme,
      );
    });
  }

  test("system scheme follows the device preference", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => {
      window.localStorage.setItem("mantine-color-scheme-value", "auto");
    });
    await openApp(page);
    await expect(page.locator("html")).toHaveAttribute(
      "data-mantine-color-scheme",
      "dark",
    );
  });
});

test.describe("accessibility", () => {
  test("navigation buttons have accessible names", async ({ page }) => {
    await openApp(page);
    const buttons = page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button");
    const count = await buttons.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const label = await buttons.nth(i).getAttribute("aria-label");
      const text = (await buttons.nth(i).textContent())?.trim();
      expect(label || text, `button ${i} needs a name`).toBeTruthy();
    }
  });

  test("keyboard Tab reaches the navigation with a visible focus indicator", async ({
    page,
  }) => {
    await openApp(page);
    const firstNav = page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button")
      .first();
    for (let i = 0; i < 20; i++) {
      if (await firstNav.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(firstNav).toBeFocused();
    const style = await firstNav.evaluate((el) => {
      const s = getComputedStyle(el);
      return { outline: s.outlineStyle, shadow: s.boxShadow };
    });
    expect(style.outline !== "none" || style.shadow !== "none").toBeTruthy();
  });

  test("floating navigation has no axe violations", async ({ page }) => {
    await openApp(page);
    await expectNoAxeViolations(
      page,
      '[aria-label="Main navigation"], nav[aria-label="Main navigation"]',
    );
  });

  test("Escape closes the settings dialog", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("reduced motion preference still renders the editor", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openApp(page);
  });
});
