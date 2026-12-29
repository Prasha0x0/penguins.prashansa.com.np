"""Export the fitted tree and the reference measurements used by the lab."""

import numpy as np
from scipy.spatial.distance import cdist
from sklearn.preprocessing import StandardScaler
from .data import MEASURES, SEED


def tree_data(estimator):
    t = estimator.tree_
    nodes = []
    for i, values in enumerate(t.value[:, 0]):
        counts = np.rint(values / values.sum() * t.n_node_samples[i]).astype(int)
        node = {
            "id": i,
            "counts": counts.tolist(),
            "species": estimator.classes_[np.argmax(counts)],
        }
        if t.children_left[i] != -1:
            feature = int(t.feature[i])
            node.update(
                feature=MEASURES[feature],
                feature_index=feature,
                threshold=t.threshold[i],
                left=int(t.children_left[i]),
                right=int(t.children_right[i]),
            )
        nodes.append(node)
    return {
        "features": MEASURES,
        "classes": estimator.classes_.tolist(),
        "nodes": nodes,
        "depth": estimator.get_depth(),
        "model": "Decision tree",
        "feature_set": "measurements",
    }


def fixtures(estimator, birds):
    rng = np.random.default_rng(SEED)
    x = rng.uniform(birds[MEASURES].min(), birds[MEASURES].max(), size=(1000, 4))
    paths = estimator.decision_path(x)
    return [
        {
            "x": row.tolist(),
            "leaf": int(leaf),
            "species": label,
            "path": paths.indices[paths.indptr[i] : paths.indptr[i + 1]].tolist(),
        }
        for i, (row, leaf, label) in enumerate(zip(x, estimator.apply(x), estimator.predict(x)))
    ]


def lab_data(birds):
    x = birds[MEASURES]
    scale = StandardScaler().fit(x)
    z = scale.transform(x)
    distances = cdist(z, z)
    np.fill_diagonal(distances, np.inf)
    nearest = np.min(distances, axis=1)
    species = birds.species.to_numpy()
    distances[species[:, None] == species] = np.inf
    rival = np.argmin(distances, axis=1)
    hardest = np.argsort(distances[np.arange(len(z)), rival], kind="stable")[:3]
    ids = birds.id.to_numpy()
    return {
        "features": MEASURES,
        "ranges": {m: [x[m].min(), x[m].max()] for m in MEASURES},
        "means": birds.groupby("species")[MEASURES].mean().to_dict("index"),
        "hardest": [
            {
                "id": int(ids[i]),
                "nearest_other_id": int(ids[rival[i]]),
                "distance": distances[i, rival[i]],
            }
            for i in hardest
        ],
        "distance": {
            "metric": "Euclidean after standardization",
            "mean": scale.mean_.tolist(),
            "scale": scale.scale_.tolist(),
            "quantile": 0.95,
            "threshold": np.quantile(nearest, 0.95),
        },
        "birds": birds[["id", "species", "island", "sex", *MEASURES]].to_dict("records"),
    }
