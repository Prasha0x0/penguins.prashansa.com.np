import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { withBrowser } from "./preview.mjs";
import { predictTree } from "../../src/penguins/tree.ts";
const read = async (name) =>
  JSON.parse(await readFile("../results/" + name + ".json", "utf8"));
const lab = await read("lab"),
  tree = await read("tree"),
  fits = (await read("simpson")).pairs[0];
async function assertSelection(page, values) {
  const expected = predictTree(tree, values);
  const distance = (row) =>
    Math.hypot(...lab.features.map((f, i) => (row[f] - values[i]) / lab.distance.scale[i]));
  const closest = lab.birds.reduce((a, b) => distance(b) < distance(a) ? b : a);
  for (const [i, f] of lab.features.entries()) {
    const input = page.locator('#' + f);
    const formatted = values[i].toFixed(1) + (f === 'body_mass_g' ? ' g' : ' mm');
    assert.equal(Number(await input.inputValue()), values[i], f);
    assert.equal(await input.getAttribute('aria-valuetext'), formatted, f);
    assert.equal(await page.locator('#value-' + f).textContent(), formatted, f);
    assert.equal(Number(await page.locator('[data-your="' + f + '"]').textContent()), values[i]);
    assert.equal(Number(await page.locator('[data-reference="' + f + '"]').textContent()), closest[f]);
  }
  assert.equal(await page.locator('#reference-id').textContent(), 'Bird ' + closest.id);
  assert.ok((await page.locator('#distance').textContent()).includes('Nearest distance ' + distance(closest).toFixed(2)));
  assert.equal(await page.locator('#prediction').textContent(), expected.species === 'Adelie' ? 'Adélie' : expected.species);
  assert.match(await page.locator('#leaf').textContent(), new RegExp('^Leaf ' + expected.leaf + ' '));
  assert.equal(await page.locator('#path li').count(), expected.path.length - 1);
  assert.deepEqual(
    await page.locator('[data-node].chosen').evaluateAll((nodes) => nodes.map((n) => Number(n.dataset.node))),
    expected.path,
  );
  const [xMin, xMax] = lab.ranges.bill_length_mm;
  const [yMin, yMax] = lab.ranges.bill_depth_mm;
  const marker = page.locator('#lab-point');
  assert.equal(Number(await marker.getAttribute('cx')), 55 + (470 * (values[0] - xMin)) / (xMax - xMin));
  assert.equal(Number(await marker.getAttribute('cy')), 268 - (225 * (values[1] - yMin)) / (yMax - yMin));
  return expected.species;
}

await withBrowser(
  async (origin, browser) => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/");
    await page.locator("#film[data-tier=stills]").waitFor();
    await page.waitForFunction(
      () => Number(document.querySelector("#film-time").value) > 0,
    );
    assert.equal(await page.locator("html").getAttribute("data-still"), "");
    await page.getByRole("button", { name: "Pause film", exact: true }).focus();
    await page.keyboard.press("Space");
    const paused = await page.locator("#film-time").inputValue();
    await page.waitForTimeout(150);
    assert.equal(await page.locator("#film-time").inputValue(), paused);
    const slider = page.locator("#grouping");
    await page.locator(".cloud").scrollIntoViewIfNeeded();
    await slider.waitFor();
    await slider.focus();
    await page.keyboard.press("End");
    assert.equal(
      await slider.getAttribute("aria-valuetext"),
      "Separate species fits",
    );
    for (const group of await page.locator("[data-group]").all()) {
      const d = await group.locator(".fit").getAttribute("d"),
        [x0, y0, x1, y1] = d.match(/-?[0-9.]+/g).map(Number);
      assert.ok(x1 > x0 && y1 < y0);
    }
    await page.keyboard.press("Home");
    const pooled = await page.locator(".pooled").getAttribute("d");
    const [x0, y0, x1, y1] = pooled.match(/-?[0-9.]+/g).map(Number);
    assert.ok(x1 > x0 && y1 > y0);
    const r = await slider.boundingBox();
    await page.mouse.move(r.x + 5, r.y + r.height / 2);
    await page.mouse.down();
    await page.mouse.move(r.x + r.width * 0.7, r.y + r.height / 2, {
      steps: 5,
    });
    await page.mouse.up();
    assert.ok(Number(await slider.inputValue()) > 45);
    await slider.focus();
    await page.keyboard.press("Home");
    const live = await browser.newPage({
      viewport: { width: 960, height: 540 },
    });
    live.on("pageerror", (e) => errors.push(e.message));
    await live.goto(origin + "/?film=worker");
    await live.locator(".film-art canvas[data-drawn]").waitFor();
    assert.equal(
      await live.locator("#film").getAttribute("data-tier"),
      "scene",
    );
    await live.locator("footer").scrollIntoViewIfNeeded();
    await live
      .locator(".film-art canvas")
      .waitFor({ state: "detached", timeout: 15000 });
    const beforeReturn = Number(await live.locator("#film-time").inputValue());
    await live.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    // Forced software WebGL exercises reconstruction of the worker canvas.
    // If it fails, report any fallback explicitly instead of a selector timeout.
    await live.locator(".film-art canvas[data-drawn], #film[data-fallback]").waitFor();
    assert.equal(
      await live.locator("#film").getAttribute("data-tier"),
      "scene",
      "Worker did not resume: " + await live.locator("#film").getAttribute("data-fallback"),
    );
    await live.waitForFunction(
      (before) => Number(document.querySelector("#film-time").value) > before,
      beforeReturn,
    );
    await live.close();
    const boxes = page.locator(".filters input");
    await boxes.nth(1).uncheck();
    await boxes.nth(2).uncheck();
    assert.match(
      await page.locator("#fit-status").innerText(),
      new RegExp(fits.species.Adelie.r.toFixed(3)),
    );
    await boxes.first().uncheck();
    assert.equal(await page.locator(".pooled").getAttribute("d"), "");
    await page.getByText("Read the fitted values", { exact: true }).click();
    await page.getByRole("link", { name: "Read the bird measurements" }).click();
    await page.waitForURL("**/lab/#measurements-table");
    const table = page.locator("#measurements-table");
    await table.locator("table").waitFor();
    assert.equal(await table.locator("tbody tr").count(), lab.birds.length);

    await page.goto(origin + "/lab/");
    assert.equal(await table.locator("tbody tr").count(), 0);
    await table.locator("summary").press("Enter");
    await table.locator("tbody tr").last().waitFor();
    assert.equal(await table.locator("tbody tr").count(), lab.birds.length);
    await table.locator("summary").press("Enter");
    await page.evaluate(() => { location.hash = "measurements-table"; });
    await table.locator("table").waitFor();
    assert.equal(await table.locator("tbody tr").count(), lab.birds.length);
    await page.locator('.instruments fieldset:not([disabled])').waitFor();
    await assertSelection(page, lab.features.map((f) => Number(lab.means.Adelie[f].toFixed(1))));
    await page.locator("[data-mean=Adelie]").click();
    await page.waitForFunction(
      () => document.querySelector("#specimen-image").hidden,
    );
    assert.ok(await page.locator("#specimen").isVisible());
    assert.ok(await page.locator("#specimen-profiles").isHidden());
    await page.locator(".compare-table summary").focus();
    await page.keyboard.press("Enter");
    for (const button of await page.locator(".presets button").all()) {
      await button.focus();
      await page.keyboard.press("Enter");
      const mean = await button.getAttribute("data-mean"),
        id = Number(await button.getAttribute("data-row"));
      const bird = mean ? lab.means[mean] : lab.birds.find((b) => b.id === id);
      await assertSelection(page, lab.features.map((f) => Number(bird[f].toFixed(1))));
    }
    const marker = page.locator("#lab-point"),
      before = await marker.getAttribute("cx");
    for (const f of lab.features) {
      await page.locator("#" + f).focus();
      await page.keyboard.press(f === "bill_depth_mm" ? "Home" : "End");
    }
    assert.notEqual(await marker.getAttribute("cx"), before);
    assert.match(
      await page.locator("#distance").innerText(),
      /This combination is farther from its nearest measured bird than is usual in this sample\./,
    );
    const noGL = await browser.newContext({
      viewport: { width: 320, height: 695 },
      reducedMotion: "reduce",
    });
    await noGL.addInitScript(() => {
      for (const ctor of [HTMLCanvasElement, globalThis.OffscreenCanvas].filter(
        Boolean,
      )) {
        const original = ctor.prototype.getContext;
        ctor.prototype.getContext = function (type, ...args) {
          return type.includes("webgl")
            ? null
            : original.call(this, type, ...args);
        };
      }
      Object.defineProperty(
        HTMLCanvasElement.prototype,
        "transferControlToOffscreen",
        { value: undefined },
      );
    });
    const fallback = await noGL.newPage();
    await fallback.goto(origin + "/");
    await fallback.locator('#film[data-tier="stills"]').waitFor();
    await fallback.waitForFunction(
      () => Number(document.querySelector("#film-time").value) > 0,
    );
    fallback.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    fallback.on("pageerror", (error) => errors.push(error.message));
    await fallback.goto(origin + "/lab/");
    await fallback.locator("[data-mean=Gentoo]").click();
    await fallback.locator("#specimen-profiles:not([hidden])").waitFor();
    assert.equal(
      await fallback.locator("[data-profile=left]").getAttribute("data-kind"),
      "Gentoo",
    );
    assert.ok(
      await fallback.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.ok(await fallback.getByText("Scroll sideways to follow the full tree.").isVisible());
    await fallback.locator("#bill_length_mm").press("End");
    assert.match(
      await fallback.locator("#distance").innerText(),
      /^This combination is farther from its nearest measured bird than is usual in this sample\./,
    );
    const maxima = lab.features.map((f) => lab.ranges[f][1]);
    for (const f of lab.features) {
      await fallback.locator('#' + f).focus();
      await fallback.keyboard.press('End');
    }
    await assertSelection(fallback, maxima);
    const profile = fallback.locator('[data-profile=left]');
    const flipper = profile.locator('.profile-wing');
    const scale = await profile.getAttribute('transform');
    const wing = await flipper.getAttribute('transform');
    await fallback.goto(origin + '/paper/');
    await fallback.goBack();
    await fallback.locator('#specimen-profiles:not([hidden])').waitFor();
    assert.equal(
      await profile.getAttribute('data-kind'),
      await assertSelection(fallback, maxima),
    );
    assert.equal(await profile.getAttribute('transform'), scale);
    assert.equal(await flipper.getAttribute('transform'), wing);
    await fallback.locator('#' + lab.features[0]).focus();
    await fallback.keyboard.press('ArrowLeft');
    const next = [Number((maxima[0] - 0.1).toFixed(1)), ...maxima.slice(1)];
    await assertSelection(fallback, next);
    await noGL.close();
    assert.deepEqual(errors, []);
    console.log(
      "Species filters, six keyboard presets, tree paths, moving point, distance warning and Back restoration passed.",
    );
  },
  ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
);
