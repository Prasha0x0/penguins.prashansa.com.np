import lab from "./data/lab.json";
import type { Measurements } from "./scene/bird";
export function nearestBird(m: Measurements) {
  const axes = lab.features as (keyof Measurements)[];
  let nearest = lab.birds[0],
    squared = Infinity;
  for (const row of lab.birds) {
    const d = axes.reduce(
      (sum, f, i) => sum + ((row[f] - m[f]) / lab.distance.scale[i]) ** 2,
      0,
    );
    if (d < squared) {
      nearest = row;
      squared = d;
    }
  }
  return { row: nearest, distance: Math.sqrt(squared) };
}
// Both profile drawings use this common ruler. The flipper attaches at its shoulder.
export function profileMeasures(m: Measurements) {
  const size = Math.cbrt(m.body_mass_g / 4000);
  return {
    size,
    bill: (m.bill_length_mm * 0.39) / size,
    depth: (m.bill_depth_mm * 0.39) / size,
    flipper: (m.flipper_length_mm * 0.39) / size,
  };
}
