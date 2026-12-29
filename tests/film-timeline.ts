import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  chapters,
  frameAt,
  duration,
  cameraAt,
  shotAt,
} from "../site/src/scene/timeline.ts";
import {
  billPair,
  groundPosition,
  separatePosition,
  fitEnds,
  species,
  type SceneData,
} from "../site/src/scene/plot.ts";
const result = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL("../results/" + name + ".json", import.meta.url),
      "utf8",
    ),
  );
const data: SceneData = { lab: result("lab"), simpson: result("simpson") };
const pair = billPair(data),
  rows = data.lab.birds;
assert.equal(new Set(rows.map((r) => r.id)).size, result("data").measured);
assert.equal(frameAt(-1).t, 0);
assert.equal(frameAt(NaN).t, 0);
assert.equal(frameAt(duration + 1).t, duration);
assert.deepEqual(
  chapters.map((c) => frameAt(c.start).chapter),
  [0, 1, 2, 3, 4],
);
for (const aspect of [16 / 9, 4 / 3, 9 / 16, 320 / 695]) {
  const shot = shotAt(aspect),
    front = rows.filter((r) => shot.ids.includes(r.id));
  assert.deepEqual(new Set(front.map((r) => r.species)), new Set(species));
  const initial = cameraAt(frameAt(0), aspect),
    closing = cameraAt(frameAt(duration), aspect);
  assert.deepEqual(initial, closing);
  assert.ok(
    initial.eye.every(
      (v, i) => Math.abs(v - [shot.eye[0], 1, shot.eye[1]][i]) < 1e-10,
    ),
  );
  for (const [i, s] of species.entries()) {
    const { pooled, grouped } = fitEnds(data, i, aspect < 0.84);
    const slope = (p: number[][]) =>
      -(p[1][1] - p[0][1]) / (p[1][0] - p[0][0]) / 3;
    assert.ok(
      Math.abs(slope(pooled) - pair.pooled.slope) < 1e-12 && slope(pooled) < 0,
    );
    assert.ok(
      Math.abs(slope(grouped) - pair.species[s].slope) < 1e-12 &&
        slope(grouped) > 0,
    );
    if (i)
      assert.deepEqual(
        pooled[0],
        fitEnds(data, i - 1, aspect < 0.84).pooled[1],
      );
    for (const row of rows.filter((r) => r.species === s)) {
      const [x, z] = groundPosition(row.bill_length_mm, row.bill_depth_mm);
      assert.ok(Math.abs(43 + x / 2 - row.bill_length_mm) < 1e-10);
      assert.ok(Math.abs(17 - z / 6 - row.bill_depth_mm) < 1e-10);
      assert.ok(
        separatePosition(
          row.bill_length_mm,
          row.bill_depth_mm,
          i,
          data.lab.means[s],
          aspect < 0.84,
        ).every(Number.isFinite),
      );
    }
  }
  for (const [time, split] of [
    [9, 0],
    [12, 0],
    [17, 1],
    [21.9, 1],
  ]) {
    const f = frameAt(time);
    assert.equal(f.rise, 1);
    assert.equal(f.split, split);
    const c = cameraAt(f, aspect);
    assert.ok(
      c.eye[1] > 50 && c.pitch > 1.55 && Math.abs(c.yaw - 2 * Math.PI) < 1e-10,
    );
  }
  for (let i = 1; i <= duration * 100; i++) {
    const a = frameAt(i / 100),
      b = frameAt((i - 1) / 100);
    assert.ok(
      Math.abs(a.split - b.split) < 0.012 && Math.abs(a.rise - b.rise) < 0.012,
    );
  }
}
for (const c of chapters)
  for (const path of [c.still, c.portrait]) {
    const img = readFileSync(new URL("../site/public" + path, import.meta.url));
    assert.equal(img.toString("ascii", 8, 12), "WEBP");
  }
console.log(
  "Verified all measured rows, fit directions, camera loop, overhead holds and chapter stills.",
);
