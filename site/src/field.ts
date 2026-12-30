import lab from './data/lab.json';
import simpson from './data/simpson.json';
export type Species = keyof typeof lab.means;
export type Feature = keyof typeof lab.ranges;
export const species = Object.keys(lab.means) as Species[];
export const features = lab.features as Feature[];
export const measurementStep = 0.1;
export function meanPreset(s: Species) {
  const mean = lab.means[s];
  return {
    bill_length_mm: Number(mean.bill_length_mm.toFixed(1)),
    bill_depth_mm: Number(mean.bill_depth_mm.toFixed(1)),
    flipper_length_mm: Number(mean.flipper_length_mm.toFixed(1)),
    body_mass_g: Number(mean.body_mass_g.toFixed(1)),
  };
}
export const label = {
  bill_length_mm: 'Bill length',
  bill_depth_mm: 'Bill depth',
  flipper_length_mm: 'Flipper length',
  body_mass_g: 'Body mass',
};
export const unit = (f: Feature) => (f === 'body_mass_g' ? 'g' : 'mm');
export const display = (s: string) => (s === 'Adelie' ? 'Adélie' : s);
export const sign = (v: number) => v.toFixed(3).replace('-', '−');
export function slopeDirection(slope: number) {
  if (slope > 0) return 'rises';
  if (slope < 0) return 'falls';
  return 'is flat';
}
export const interval = (v: number[]) => v.map(sign).join(' to ');
export const pair = simpson.pairs.find((p) => p.x === 'bill_length_mm' && p.y === 'bill_depth_mm')!;
export const [xMin, xMax] = lab.ranges.bill_length_mm;
export const [yMin, yMax] = lab.ranges.bill_depth_mm;
export const px = (v: number) => 55 + (470 * (v - xMin)) / (xMax - xMin);
export const py = (v: number) => 268 - (225 * (v - yMin)) / (yMax - yMin);
export const fitPath = (x: number[], slope: number, intercept: number) =>
  x
    .map((v, i) => (i ? 'L' : 'M') + px(v).toFixed(2) + ' ' + py(intercept + slope * v).toFixed(2))
    .join(' ');
