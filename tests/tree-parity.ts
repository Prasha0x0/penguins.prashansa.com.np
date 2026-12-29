import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { predictTree } from "../src/penguins/tree.ts"

function read(path: string) {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"))
}
const tree = read("../results/tree.json")
const cases = read("./fixtures/tree.json")
assert.equal(cases.length, 1000)
for (const sample of cases) {
  const { counts, ...result } = predictTree(tree, sample.x)
  assert.deepEqual(result, { path: sample.path, leaf: sample.leaf, species: sample.species })
  assert.equal(counts.length, tree.classes.length)
}
console.log(`${cases.length} paths, leaves and species agree with scikit-learn.`)
