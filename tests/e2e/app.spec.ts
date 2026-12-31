import { expect, test, type Locator, type Page } from "@playwright/test";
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
    await expect(
      sections.locator('.mantine-NavLink-root[data-active="true"]'),
    ).toContainText("Backup & recovery");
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

  test.describe("dialog dragging", () => {
    const openSettings = async (page: Page) => {
      await openApp(page);
      await page.getByRole("button", { name: "Settings" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toHaveCSS("opacity", "1");
      return dialog;
    };

    // Drags from the dialog title. The header is the drag handle.
    const dragHeaderBy = async (
      page: Page,
      dialog: Locator,
      dx: number,
      dy: number,
    ) => {
      const handle = dialog.getByRole("heading").first();
      const box = await handle.boundingBox();
      if (!box) throw new Error("dialog header not visible");
      const startX = box.x + box.width / 2;
      const startY = box.y + box.height / 2;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX + dx, startY + dy, { steps: 5 });
      await page.mouse.up();
    };

    test("moves the dialog when its header is dragged", async ({ page }) => {
      const dialog = await openSettings(page);
      const before = await dialog.boundingBox();
      if (!before) throw new Error("dialog not visible");
      await dragHeaderBy(page, dialog, 80, 40);
      const after = await dialog.boundingBox();
      const viewport = page.viewportSize();
      if (!after || !viewport) throw new Error("dialog or viewport missing");
      // The dialog can't leave the viewport, so the expected move is clamped to the free space.
      const expectedX = Math.min(
        80,
        viewport.width - (before.x + before.width),
      );
      const expectedY = Math.min(
        40,
        viewport.height - (before.y + before.height),
      );
      expect(after.x - before.x).toBeCloseTo(expectedX, 0);
      expect(after.y - before.y).toBeCloseTo(expectedY, 0);
    });

    test("keeps the dialog inside the viewport", async ({ page }) => {
      const dialog = await openSettings(page);
      await dragHeaderBy(page, dialog, 5000, 5000);
      const box = await dialog.boundingBox();
      const viewport = page.viewportSize();
      if (!box || !viewport) throw new Error("dialog or viewport missing");
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(box.y).toBeGreaterThanOrEqual(-1);
    });

    test("close button still works after the dialog was dragged", async ({
      page,
    }) => {
      const dialog = await openSettings(page);
      await dragHeaderBy(page, dialog, 60, 30);
      await dialog.getByRole("button", { name: "Close dialog" }).click();
      await expect(dialog).toBeHidden();
    });

    test("reopening the dialog resets it to the centre", async ({ page }) => {
      const dialog = await openSettings(page);
      const centred = await dialog.boundingBox();
      await dragHeaderBy(page, dialog, 120, 80);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await page.getByRole("button", { name: "Settings" }).click();
      await expect(dialog).toHaveCSS("opacity", "1");
      const reopened = await dialog.boundingBox();
      if (!centred || !reopened) throw new Error("dialog not visible");
      expect(reopened.x).toBeCloseTo(centred.x, 0);
      expect(reopened.y).toBeCloseTo(centred.y, 0);
    });
  });

  test("reduced motion preference still renders the editor", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openApp(page);
  });
});
