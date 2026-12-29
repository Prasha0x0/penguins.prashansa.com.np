import type { Measurements, Species } from "./bird";
export interface Fit {
  slope: number;
  intercept: number;
  x_range: number[];
}
interface Pair {
  x: string;
  y: string;
  pooled: Fit;
  species: Record<Species, Fit>;
}
export interface SceneData {
  lab: {
    birds: (Measurements & { species: Species; id: number })[];
    means: Record<Species, Measurements>;
  };
  simpson: { pairs: Pair[] };
}
export const species = ["Adelie", "Chinstrap", "Gentoo"] as const;
export const billPair = (data: SceneData) => {
  const pair = data.simpson.pairs.find(
    (p) => p.x === "bill_length_mm" && p.y === "bill_depth_mm",
  );
  if (!pair) throw Error("Missing bill fits");
  return pair;
};
export const groundPosition = (
  length: number,
  depth: number,
): [number, number] => [(length - 43) * 2, (17 - depth) * 6];
// Origins move apart while both bill axes keep their direction and relative scale.
export function separatePosition(
  length: number,
  depth: number,
  index: number,
  mean: Measurements,
  portrait: boolean,
): [number, number] {
  const scale = portrait ? 0.66 : 0.64;
  const x = portrait ? 0 : (index - 1) * 23;
  const z = portrait ? (index - 1) * 21 : (index - 1) * 3.6;
  return [
    x + 2 * scale * (length - mean.bill_length_mm),
    z - 6 * scale * (depth - mean.bill_depth_mm),
  ];
}
export function fitEnds(data: SceneData, index: number, portrait: boolean) {
  const pair = billPair(data),
    kind = species[index],
    fit = pair.species[kind];
  const [lo, hi] = pair.pooled.x_range;
  const pooled = [index, index + 1].map((k) => {
    const x = lo + ((hi - lo) * k) / 3;
    return groundPosition(x, pair.pooled.intercept + x * pair.pooled.slope);
  });
  const grouped = fit.x_range.map((x) =>
    separatePosition(
      x,
      fit.intercept + fit.slope * x,
      index,
      data.lab.means[kind],
      portrait,
    ),
  );
  return { pooled, grouped };
}
