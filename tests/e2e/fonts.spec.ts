/// <reference types="node" />
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("exported ASS renders its embedded font exactly like the original font", async ({
  page,
}) => {
  test.skip(
    !process.env.LIBASS_TEST_FONT,
    "Set LIBASS_TEST_FONT to a local TTF or OTF file.",
  );
  const font = await readFile(process.env.LIBASS_TEST_FONT!);
  await page.route("**/libass-test-font.ttf", (route) =>
    route.fulfill({ body: font, contentType: "font/ttf" }),
  );
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const metadataUrl = "/src/modules/styles/utils/fontMetadata.ts";
    const embeddedUrl = "/src/modules/styles/utils/embeddedFonts.ts";
    const assUrl = "/src/modules/ass/utils/ass.ts";
    const rendererUrl = "/node_modules/.vite/deps/libass-wasm.js";
    const fontsUrl = "/src/modules/styles/config/fonts.ts";
    const [
      { readFontNames },
      { embedFont, decodeUu },
      { createEmptyScript, createSubtitleItem, serializeAss, parseAss },
      { default: Renderer },
      { LIBASS_FALLBACK_FONT_URL },
    ] = await Promise.all([
      import(metadataUrl),
      import(embeddedUrl),
      import(assUrl),
      import(rendererUrl),
      import(fontsUrl),
    ]);
    const bytes = new Uint8Array(
      await (await fetch("/libass-test-font.ttf")).arrayBuffer(),
    );
    const family = readFontNames(bytes)[0];
    const script = createEmptyScript({ playResX: 640, playResY: 360 });
    script.styles[0].Fontname = family;
    script.styles[0].Fontsize = "40";
    script.events = [
      createSubtitleItem({
        start: 0,
        end: 2000,
        text: "Embedded fonts: Wi mm 123",
        style: script.styles[0].Name,
      }),
    ];
    const exported = serializeAss(
      embedFont(script, "renderer-test.ttf", bytes),
    );
    const reparsed = parseAss(exported);
    const data = reparsed.extraSections
      .find((section: { name: string }) => section.name === "Fonts")
      .lines.slice(1);
    const exactBytes =
      decodeUu(data).every((byte: number, i: number) => byte === bytes[i]) &&
      decodeUu(data).length === bytes.length;
    const workerUrl = URL.createObjectURL(
      new Blob(
        [
          `self.Module = { locateFile: () => ${JSON.stringify(new URL("/node_modules/libass-wasm/dist/js/subtitles-octopus-worker.wasm", location.href).href)} }; importScripts(${JSON.stringify(new URL("/node_modules/libass-wasm/dist/js/subtitles-octopus-worker.js", location.href).href)});`,
        ],
        { type: "text/javascript" },
      ),
    );
    const render = async (content: string, fonts: string[]) => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      document.body.append(canvas);
      let renderer: import("libass-wasm").default | undefined;
      try {
        await new Promise<void>((resolve, reject) => {
          renderer = new Renderer({
            canvas,
            subContent: content,
            workerUrl,
            fallbackFont: new URL(LIBASS_FALLBACK_FONT_URL, location.href).href,
            fonts,
            onReady: resolve,
            onError: reject,
          });
        });
        renderer!.resize(640, 360);
        renderer!.setIsPaused(true, 1);
        const context = canvas.getContext("2d")!;
        const deadline = performance.now() + 10000;
        while (performance.now() < deadline) {
          const pixels = context.getImageData(0, 0, 640, 360).data;
          if (pixels.some((value, i) => i % 4 === 3 && value > 0))
            return Array.from(pixels);
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        throw new Error("Libass produced no subtitle pixels.");
      } finally {
        renderer?.dispose();
        canvas.remove();
      }
    };
    try {
      const embedded = await render(exported, []);
      const external = await render(serializeAss(script), [
        new URL("/libass-test-font.ttf", location.href).href,
      ]);
      const missing = await render(serializeAss(script), []);
      return {
        family,
        exactBytes,
        embeddedEqualsExternal: embedded.every(
          (pixel, i) => pixel === external[i],
        ),
        embeddedDiffersFromFallback: embedded.some(
          (pixel, i) => pixel !== missing[i],
        ),
      };
    } finally {
      URL.revokeObjectURL(workerUrl);
    }
  });
  expect(result.exactBytes).toBe(true);
  expect(result.embeddedEqualsExternal).toBe(true);
  expect(result.embeddedDiffersFromFallback).toBe(true);
});
