/** Traverse the exported scikit-learn tree in input feature order. */
export interface TreeNode {
  id: number
  species: string
  counts: number[]
  feature_index?: number
  threshold?: number
  left?: number
  right?: number
}

export function predictTree(tree: { nodes: TreeNode[]; features: string[] }, x: number[]) {
  if (x.length !== tree.features.length || !x.every(Number.isFinite)) {
    throw new RangeError("Expected one finite measurement per feature")
  }
  const path: number[] = []
  let node = tree.nodes[0]
  while (true) {
    path.push(node.id)
    if (node.feature_index === undefined) {
      return { path, leaf: node.id, species: node.species, counts: node.counts }
    }
    // scikit-learn converts input measurements to float32 before comparison.
    const left = Math.fround(x[node.feature_index]) <= node.threshold!
    node = tree.nodes[left ? node.left! : node.right!]
  }
}
