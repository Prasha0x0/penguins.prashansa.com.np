import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import sharp from "sharp";
import { withBrowser } from "./preview.mjs";
const lab = JSON.parse(await readFile("../results/lab.json", "utf8"));
const module = (await readdir("dist/_astro")).find((n) =>
  /^specimen\..*\.js$/.test(n),
);
assert.ok(module, "Build the lab first");
await withBrowser(
  async (origin, browser) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    await page.goto(origin + "/lab/");
    await page.locator("[data-mean=Adelie]").click();
    await page.waitForFunction(
      () =>
        document.querySelector("#specimen-image").hidden &&
        !document.querySelector("#specimen").hidden,
    );
    const png = await page
      .locator("#specimen")
      .evaluate((el) => el.toDataURL().split(",")[1]);
    await sharp(Buffer.from(png, "base64"))
      .resize(720, 410)
      .webp({ quality: 90 })
      .toFile("public/birds/comparison.webp");
    for (const [species, values] of Object.entries(lab.means)) {
      const bytes = await page.evaluate(
        async ({ module, species, values }) => {
          const { mountSpecimen } = await import("/_astro/" + module);
          const canvas = document.createElement("canvas");
          canvas.width = 360;
          canvas.height = 320;
          const view = mountSpecimen(canvas);
          view.update(species, values);
          const pixels = canvas.toDataURL().split(",")[1];
          view.dispose();
          return pixels;
        },
        { module, species, values },
      );
      await sharp(Buffer.from(bytes, "base64"))
        .webp({ quality: 92 })
        .toFile("public/birds/" + species + ".webp");
    }
  },
  ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
);
