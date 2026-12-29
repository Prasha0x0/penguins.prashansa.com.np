import { px, py, species, pair, display, sign, type Species } from "../field";

const cloud = document.querySelector<HTMLElement>(".cloud:has(.reversal)");
if (cloud) mount(cloud);

function mount(cloud: HTMLElement) {
  const slider = cloud.querySelector<HTMLInputElement>("#grouping")!;
  const svg = cloud.querySelector<SVGSVGElement>(".scatter")!;
  const axes = svg.querySelector<SVGGElement>("[data-axes]")!;
  const pooled = svg.querySelector<SVGPathElement>(".pooled")!;
  const status = cloud.querySelector<HTMLOutputElement>("#fit-status")!;
  const caption = cloud.querySelector("figcaption")!;
  const groups = species.map((s) => {
    const group = svg.querySelector<SVGGElement>('[data-group="' + s + '"]')!;
    const marks = [...group.querySelectorAll<SVGPathElement>(".dot")].map(
      (el) => ({
        el,
        x: Number(el.dataset.length),
        y: Number(el.dataset.depth),
      }),
    );
    const frame = svg.querySelector<SVGGElement>('[data-facet="' + s + '"]')!;
    const lengths = marks.map((p) => p.x),
      depths = marks.map((p) => p.y);
    return {
      s,
      group,
      marks,
      frame,
      line: group.querySelector<SVGPathElement>(".fit")!,
      lo: Math.floor(Math.min(...lengths)),
      hi: Math.ceil(Math.max(...lengths)),
      bottom: Math.floor(Math.min(...depths)),
      top: Math.ceil(Math.max(...depths)),
    };
  });
  let mobile = false;
  const mix = (a: number, b: number, w: number) => a + (b - a) * w;
  function render() {
    const f = slider.valueAsNumber / 100;
    const selected = new Set(
      [
        ...cloud.querySelectorAll<HTMLInputElement>(".filters input:checked"),
      ].map((el) => el.value),
    );
    const included = groups.filter((g) => selected.has(g.s));
    const birds = included.flatMap((g) => g.marks);
    const offset = mobile ? 120 : 0;
    svg.setAttribute("viewBox", mobile ? "0 0 600 640" : "0 0 600 316");
    axes.setAttribute("transform", "translate(0 " + offset + ")");
    axes.setAttribute("opacity", String(Math.max(0, 1 - 4 * f)));
    const n = birds.length;
    const meanX = birds.reduce((v, p) => v + p.x, 0) / n,
      meanY = birds.reduce((v, p) => v + p.y, 0) / n;
    const xx = birds.reduce((v, p) => v + (p.x - meanX) ** 2, 0),
      yy = birds.reduce((v, p) => v + (p.y - meanY) ** 2, 0);
    const xy = birds.reduce((v, p) => v + (p.x - meanX) * (p.y - meanY), 0);
    const slope = xy / xx,
      fitY = (x: number) => meanY + slope * (x - meanX);
    const low = Math.min(...birds.map((p) => p.x)),
      high = Math.max(...birds.map((p) => p.x));
    pooled.setAttribute(
      "d",
      n
        ? "M" +
            px(low) +
            " " +
            (offset + py(fitY(low))) +
            "L" +
            px(high) +
            " " +
            (offset + py(fitY(high)))
        : "",
    );
    pooled.setAttribute("opacity", String(1 - Math.min(1, f * 10)));
    groups.forEach((g, i) => {
      const { s, marks, frame, group } = g,
        ordinal = included.indexOf(g);
      group.classList.toggle("excluded", ordinal < 0);
      frame.classList.toggle("excluded", ordinal < 0);
      if (ordinal < 0) return;
      const left = mobile ? 86 : 34 + i * 197,
        right = mobile ? 535 : left + 155;
      const top = mobile ? 31 + i * 209 : 66,
        bottom = mobile ? top + 143 : 228;
      const lx = (x: number) =>
        left + ((x - g.lo) / (g.hi - g.lo)) * (right - left);
      const ly = (y: number) =>
        bottom - ((y - g.bottom) / (g.top - g.bottom)) * (bottom - top);
      const factor = f * f * (3 - 2 * f);
      for (const p of marks)
        p.el.setAttribute(
          "transform",
          "translate(" +
            mix(px(p.x), lx(p.x), factor).toFixed(2) +
            " " +
            mix(offset + py(p.y), ly(p.y), factor).toFixed(2) +
            ")",
        );
      const fit = pair.species[s as Species];
      const ends = fit.x_range.map((x, j) => {
        const start = low + ((high - low) * (ordinal + j)) / included.length;
        return (
          mix(px(start), lx(x), factor).toFixed(2) +
          " " +
          mix(
            offset + py(fitY(start)),
            ly(fit.intercept + fit.slope * x),
            factor,
          ).toFixed(2)
        );
      });
      g.line.setAttribute("d", "M" + ends.join("L"));
      g.line.setAttribute("opacity", String(Math.min(1, 10 * f)));
      frame.setAttribute("opacity", String(Math.max(0, (f - 0.6) / 0.4)));
      frame
        .querySelector("path")!
        .setAttribute("d", "M" + left + " " + top + "V" + bottom + "H" + right);
      const label = (selector: string, x: number, y: number, value: string) => {
        const el = frame.querySelector(selector)!;
        el.setAttribute("x", String(x));
        el.setAttribute("y", String(y));
        el.textContent = value;
      };
      label(".facet-name", left, top - 8, display(s));
      label(".facet-lo", left, bottom + 20, String(g.lo));
      label(".facet-hi", right, bottom + 20, g.hi + " mm");
      label(".facet-depth", left - 5, top + 13, String(g.top));
      label(".facet-bottom", left - 5, bottom, String(g.bottom));
    });
    const state = !f
      ? "One pooled fit"
      : f === 1
        ? "Separate species fits"
        : "Separating species, " + slider.value + " percent";
    slider.setAttribute("aria-valuetext", state);
    cloud.style.setProperty("--separation", slider.value + "%");
    const summary = !n
      ? "Select a species to fit a line."
      : f === 1
        ? included
            .map((g) => display(g.s) + " " + sign(pair.species[g.s].r))
            .join(" · ")
        : n + " birds · pooled correlation " + sign(xy / Math.sqrt(xx * yy));
    if (status.textContent !== summary) status.textContent = summary;
    caption.textContent = !f
      ? "Bill length runs across the plot. Bill depth runs upwards. The dashed line fits the selected birds together. Margin bars count all birds."
      : f === 1
        ? "Each panel has its own millimetre scales. Bill length runs across and depth runs upwards. Each line fits only the birds in its panel."
        : "The same birds move into separate panels. The turning paths connect the pooled fit to the species fits.";
  }
  slider.addEventListener("input", render);
  cloud.querySelector(".filters")!.addEventListener("change", render);
  new ResizeObserver(([entry]) => {
    const narrow = entry.contentRect.width < 510;
    if (narrow !== mobile) {
      mobile = narrow;
      render();
    }
  }).observe(cloud);
  render();
  cloud.querySelector<HTMLElement>(".reversal")!.hidden = false;
  cloud.querySelector<HTMLFieldSetElement>(".filters")!.disabled = false;
}
