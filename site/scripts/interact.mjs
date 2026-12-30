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

const turn = (slope) => slope > 0 ? "rises" : slope < 0 ? "falls" : "is flat";
const togetherText = "All birds together, the line " + turn(fits.pooled.slope);
const speciesTurns = new Set(Object.values(fits.species).map((fit) => turn(fit.slope)));
assert.equal(speciesTurns.size, 1, "The species lines must share one direction");
const apartText = "Three species apart, each line " + [...speciesTurns][0];

async function assertReversal(page) {
  const slider = page.locator("#grouping");
  await page.locator(".cloud").scrollIntoViewIfNeeded();
  await slider.waitFor();
  assert.equal(await slider.getAttribute("aria-valuetext"), togetherText);
  await slider.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < 3; i++) await page.keyboard.press("PageUp");
  assert.equal(await slider.inputValue(), "30");
  assert.equal(await slider.getAttribute("aria-valuetext"), "30 percent. " + togetherText);
  assert.ok(await page.locator("[data-axes]").isVisible());
  assert.ok(await page.locator(".pooled").isVisible());

  // Sweep the range, including both sides of the view change.
  const snapshots = await slider.evaluate((input) => {
    const svg = document.querySelector(".scatter");
    const visible = (el) => !!el && getComputedStyle(el).display !== "none" &&
      Number(getComputedStyle(el).opacity) > 0;
    const visibleCount = (selector) => [...svg.querySelectorAll(selector)].filter(visible).length;
    return Array.from({ length: 101 }, (_, value) => {
      input.value = String(value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return {
        pooledAxes: visible(svg.querySelector("[data-axes]")),
        pooledLine: visible(svg.querySelector(".pooled")),
        panels: visibleCount("[data-facet]"),
        speciesLines: visibleCount(".fit"),
        description: svg.querySelector("desc").textContent,
        status: document.querySelector("#fit-status").textContent,
        point: svg.querySelector(".dot").getAttribute("transform"),
        valueText: input.getAttribute("aria-valuetext"),
      };
    });
  });
  const pooledStatus = fits.pooled.n + " birds · pooled correlation " +
    fits.pooled.r.toFixed(3).replace("-", "−");
  const speciesStatus = Object.entries(fits.species)
    .map(([name, fit]) => (name === "Adelie" ? "Adélie" : name) + " " + fit.r.toFixed(3))
    .join(" · ");
  for (const [value, state] of snapshots.entries()) {
    const separate = value >= 50;
    assert.equal(state.pooledAxes, !separate, String(value));
    assert.equal(state.valueText, (value % 100 ? value + " percent. " : "") +
      (separate ? apartText : togetherText));
    assert.equal(state.pooledLine, !separate, String(value));
    assert.equal(state.panels, separate ? 3 : 0, String(value));
    assert.equal(state.speciesLines, separate ? 3 : 0, String(value));
    assert.equal(state.point, snapshots[separate ? 100 : 0].point, String(value));
    assert.equal(state.status, separate ? speciesStatus : pooledStatus);
    assert.ok(state.description.includes(state.status));
    assert.equal(state.description.includes("Margin bars"), !separate);
    assert.match(state.description, separate ? /Gentoo line rises/ : /dashed line falls/);
  }

  await slider.press("End");
  assert.equal(await slider.getAttribute("aria-valuetext"), apartText);
  for (const facet of await page.locator("[data-facet]").all()) {
    const name = await facet.getAttribute("data-facet");
    const group = page.locator('[data-group="' + name + '"]');
    assert.equal(await facet.locator(".facet-x-title").textContent(), "Bill length (mm)");
    assert.equal(await facet.locator(".facet-y-title").textContent(), "Bill depth (mm)");
    const axes = await facet.locator("path").getAttribute("d");
    const [left, top, bottom, right] = axes.match(/-?[0-9.]+/g).map(Number);
    const tick = async (selector) => Number(await facet.locator(selector).textContent());
    const lo = await tick(".facet-lo"), hi = await tick(".facet-hi");
    const min = await tick(".facet-bottom"), max = await tick(".facet-depth");
    const x = (length) => left + (length - lo) / (hi - lo) * (right - left);
    const y = (depth) => bottom - (depth - min) / (max - min) * (bottom - top);
    const d = await group.locator(".fit").getAttribute("d");
    const expected = fits.species[name].x_range.flatMap((length) =>
      [x(length), y(fits.species[name].intercept + fits.species[name].slope * length)]);
    assert.deepEqual(d.match(/-?[0-9.]+/g).map(Number), expected.map((p) => Number(p.toFixed(2))));
    const marks = await group.locator(".dot").evaluateAll((dots) => dots.map((dot) =>
      [Number(dot.dataset.length), Number(dot.dataset.depth), dot.getAttribute("transform")]));
    for (const [length, depth, transform] of marks) {
      assert.equal(transform, "translate(" + x(length).toFixed(2) + " " + y(depth).toFixed(2) + ")");
    }
  }
  await slider.press("Home");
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
    await assertReversal(page);
    const slider = page.locator("#grouping");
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
    const adelieText = "Adélie only, the line " + turn(fits.species.Adelie.slope);
    await boxes.nth(1).uncheck();
    await boxes.nth(2).uncheck();
    assert.equal(await slider.getAttribute("aria-valuetext"), adelieText);
    assert.match(
      await page.locator("#fit-status").innerText(),
      new RegExp(fits.species.Adelie.r.toFixed(3)),
    );
    await slider.press("End");
    assert.equal(await page.locator("#fit-status").innerText(), "Adélie " + fits.species.Adelie.r.toFixed(3));
    assert.equal(await slider.getAttribute("aria-valuetext"), adelieText);
    assert.ok(await page.locator('[data-facet="Gentoo"]').isHidden());
    assert.doesNotMatch(await page.locator("#scatter-desc").textContent(), /Gentoo/);
    await boxes.first().uncheck();
    assert.equal(await slider.getAttribute("aria-valuetext"), "No birds selected");
    assert.ok(await page.locator(".pooled").isHidden());
    assert.ok(await page.locator("[data-axes]").isVisible());
    assert.match(await page.locator("#scatter-desc").textContent(), /No birds are selected/);
    await page.getByText("Read the fitted values", { exact: true }).click();
    await page.getByRole("link", { name: "Read the bird measurements" }).click();
    await page.waitForURL("**/lab/#measurements-table");
    const table = page.locator("#measurements-table");
    await table.locator("table").waitFor();
    assert.equal(await table.locator("tbody tr").count(), lab.birds.length);

    const labSource = await (await fetch(origin + "/lab/")).text();
    for (const f of lab.features) {
      const start = lab.means.Adelie[f].toFixed(1) + (f === "body_mass_g" ? " g" : " mm");
      assert.match(labSource, new RegExp(`<input id="${f}"[^>]*aria-valuetext="${start}"`), f);
    }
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

    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await phone.goto(origin + "/");
    await assertReversal(phone);
    await phone.goto(origin + "/lab/");
    await phone.locator('.instruments fieldset:not([disabled])').waitFor();
    const drawing = await phone.locator(".paired-stage").boundingBox();
    const firstSlider = await phone.locator("#bill_length_mm").boundingBox();
    assert.ok(drawing.y >= 0 && drawing.y + drawing.height < firstSlider.y);
    assert.ok(firstSlider.y + firstSlider.height <= 844, "The first measurement is below the phone viewport");
    await phone.close();

    const staticPage = await browser.newPage({ javaScriptEnabled: false });
    await staticPage.goto(origin + "/#story");
    assert.ok(await staticPage.locator("#grouping").isHidden());
    assert.ok(await staticPage.locator(".filters").isHidden());
    const story = await staticPage.locator("#story > .spread").first().innerText();
    assert.match(story, /falling line/);
    assert.match(story, /Within each species, the line rises/);
    assert.doesNotMatch(story, /drag|choose which birds/i);
    await staticPage.getByText("Read the fitted values", { exact: true }).press("Enter");
    assert.ok(await staticPage.locator("#fitted-values table").isVisible());
    await staticPage.goto(origin + "/paper/");
    assert.ok(await staticPage.getByText(/4 models tied. Each identified 254 of 256 birds correctly/).isVisible());
    await staticPage.close();
    assert.deepEqual(errors, []);
    console.log(
      "Chart scales, fits and descriptions passed at all slider values on desktop and phone. No-script evidence, species filters, keyboard presets, lab layout, tree paths and Back restoration passed.",
    );
  },
  ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
);
