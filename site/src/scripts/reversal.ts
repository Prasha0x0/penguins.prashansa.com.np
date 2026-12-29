import { px, py, species, pair, display, sign, fitPath } from "../field";

function slopeDirection(slope: number) {
  if (slope > 0) return "rises";
  if (slope < 0) return "falls";
  return "is flat";
}

const cloud = document.querySelector<HTMLElement>(".cloud:has(.reversal)");
if (cloud) mount(cloud);

function mount(cloud: HTMLElement) {
  const slider = cloud.querySelector<HTMLInputElement>("#grouping")!;
  const filters = cloud.querySelector<HTMLFieldSetElement>(".filters")!;
  const svg = cloud.querySelector<SVGSVGElement>(".scatter")!;
  const axes = svg.querySelector<SVGGElement>("[data-axes]")!;
  const pooled = svg.querySelector<SVGPathElement>(".pooled")!;
  const description = svg.querySelector("desc")!;
  const status = cloud.querySelector<HTMLOutputElement>("#fit-status")!;
  const caption = cloud.querySelector("figcaption")!;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const groups = species.map((s) => {
    const group = svg.querySelector<SVGGElement>(`[data-group="${s}"]`)!;
    const dots = group.querySelector<SVGGElement>("[data-dots]")!;
    const marks = [...dots.querySelectorAll<SVGPathElement>(".dot")].map(
      (el) => ({ el, x: Number(el.dataset.length), y: Number(el.dataset.depth) }),
    );
    const lengths = marks.map((p) => p.x);
    const depths = marks.map((p) => p.y);
    return {
      s,
      group,
      dots,
      marks,
      frame: svg.querySelector<SVGGElement>(`[data-facet="${s}"]`)!,
      line: group.querySelector<SVGPathElement>(".fit")!,
      lo: Math.floor(Math.min(...lengths)),
      hi: Math.ceil(Math.max(...lengths)),
      bottom: Math.floor(Math.min(...depths)),
      top: Math.ceil(Math.max(...depths)),
    };
  });

  let mobile = cloud.clientWidth < 550;
  let previousView: boolean | undefined;
  let animations: Animation[] = [];

  function render() {
    const separate = slider.valueAsNumber >= 50;
    const selected = new Set([...filters.querySelectorAll<HTMLInputElement>("input:checked")]
      .map((el) => el.value));
    const included = groups.filter((g) => selected.has(g.s));
    const birds = included.flatMap((g) => g.marks);
    const n = birds.length;
    const splitLayout = separate && n > 0;

    cloud.dataset.fitView = separate ? "species" : "pooled";
    svg.classList.toggle("scatter-narrow", mobile);
    const height = mobile && splitLayout ? 13 + 209 * included.length : 316;
    svg.setAttribute("viewBox", `0 0 600 ${height}`);
    axes.classList.toggle("excluded", splitLayout);
    pooled.classList.toggle("excluded", separate || n === 0);

    let pooledCorrelation = "";
    let pooledDirection = "";
    if (!separate && n) {
      const meanX = birds.reduce((sum, p) => sum + p.x, 0) / n;
      const meanY = birds.reduce((sum, p) => sum + p.y, 0) / n;
      const xx = birds.reduce((sum, p) => sum + (p.x - meanX) ** 2, 0);
      const yy = birds.reduce((sum, p) => sum + (p.y - meanY) ** 2, 0);
      const xy = birds.reduce((sum, p) => sum + (p.x - meanX) * (p.y - meanY), 0);
      const slope = xy / xx;
      const lengths = birds.map((p) => p.x);
      pooled.setAttribute("d", fitPath([Math.min(...lengths), Math.max(...lengths)],
        slope, meanY - slope * meanX));
      pooledCorrelation = sign(xy / Math.sqrt(xx * yy));
      pooledDirection = slopeDirection(slope);
    } else {
      pooled.removeAttribute("d");
    }

    groups.forEach((g, i) => {
      const { s, frame, group, line } = g;
      const visible = selected.has(s);
      group.classList.toggle("excluded", !visible);
      frame.classList.toggle("excluded", !visible || !separate);
      line.classList.toggle("excluded", !separate);
      if (!visible) return;

      const left = mobile ? 86 : 55 + i * 195;
      const right = mobile ? 535 : left + 137;
      const top = mobile ? 31 + included.indexOf(g) * 209 : 66;
      const bottom = mobile ? top + 132 : 228;
      const lx = separate
        ? (x: number) => left + ((x - g.lo) / (g.hi - g.lo)) * (right - left)
        : px;
      const ly = separate
        ? (y: number) => bottom - ((y - g.bottom) / (g.top - g.bottom)) * (bottom - top)
        : py;

      for (const { el, x, y } of g.marks) {
        el.setAttribute("transform", `translate(${lx(x).toFixed(2)} ${ly(y).toFixed(2)})`);
      }
      if (!separate) return;

      const fit = pair.species[s];
      line.setAttribute("d", fit.x_range.map((x, j) =>
        `${j ? "L" : "M"}${lx(x).toFixed(2)} ${ly(fit.intercept + fit.slope * x).toFixed(2)}`
      ).join(""));
      frame.querySelector("path")!.setAttribute("d", `M${left} ${top}V${bottom}H${right}`);
      function label(selector: string, x: number, y: number, value?: number) {
        const el = frame.querySelector(selector)!;
        el.setAttribute("x", String(x));
        el.setAttribute("y", String(y));
        if (value !== undefined) el.textContent = String(value);
      }
      label(".facet-name", left, top - 8);
      label(".facet-lo", left, bottom + 20, g.lo);
      label(".facet-hi", right, bottom + 20, g.hi);
      label(".facet-depth", left - 5, top + 4, g.top);
      label(".facet-bottom", left - 5, bottom, g.bottom);
      label(".facet-x-title", (left + right) / 2, bottom + 42);
      const depthTitle = frame.querySelector(".facet-y-title")!;
      depthTitle.setAttribute("transform", `translate(${left - (mobile ? 39 : 28)} ${(top + bottom) / 2}) rotate(-90)`);
    });

    const summary = !n
      ? "Select a species to fit a line."
      : separate
        ? included.map(({s}) => display(s) + " " + sign(pair.species[s].r)).join(" · ")
        : n + " birds · pooled correlation " + pooledCorrelation;
    const note = !n
      ? "No birds are selected. Margin bars count all birds."
      : separate
        ? "Each panel has its own millimetre scales. Each coloured line fits the birds in that panel."
        : "The dashed line fits the selected birds together. Margin bars count all birds.";
    const directions = !n ? "" : separate
      ? included.map(({s}) => "The " + display(s) + " line " + slopeDirection(pair.species[s].slope) + ".").join(" ")
      : "The dashed line " + pooledDirection + ".";
    const accessibleText = ["Bill length runs across. Bill depth runs up.", note, directions, summary]
      .filter(Boolean).join(" ");
    if (description.textContent !== accessibleText) description.textContent = accessibleText;
    if (caption.textContent !== note) caption.textContent = note;
    if (status.textContent !== summary) status.textContent = summary;

    if (previousView !== undefined && previousView !== separate) {
      animations.forEach((animation) => animation.cancel());
      animations = reducedMotion.matches ? [] : included.map(({dots}) =>
        dots.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 240, easing: "ease-out" }));
    }
    previousView = separate;
  }

  function updateSlider() {
    const value = slider.valueAsNumber;
    const separate = value >= 50;
    const view = separate ? "Separate species fits" : "One pooled fit";
    slider.setAttribute("aria-valuetext",
      value === 0 || value === 100 ? view : `${value} percent. ${view}`);
    if (separate !== previousView) render();
  }

  slider.addEventListener("input", updateSlider);
  filters.addEventListener("change", render);
  new ResizeObserver(([entry]) => {
    const narrow = entry.contentRect.width < 510;
    if (narrow !== mobile) {
      mobile = narrow;
      render();
    }
  }).observe(cloud);
  updateSlider();
  cloud.querySelector<HTMLElement>(".reversal")!.hidden = false;
  filters.hidden = false;
  filters.disabled = false;
}
