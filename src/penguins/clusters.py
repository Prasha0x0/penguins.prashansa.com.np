"""Compare K-means partitions of standardized measurements."""

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import adjusted_rand_score, silhouette_score
from sklearn.preprocessing import StandardScaler
from .data import MEASURES, SEED


def cluster_report(birds):
    x = StandardScaler().fit_transform(birds[MEASURES])
    rng = np.random.default_rng(SEED)
    samples = [rng.choice(len(x), size=int(0.8 * len(x)), replace=False) for _ in range(30)]
    rows = []
    for k in range(2, 7):
        km = KMeans(k, n_init=10, random_state=SEED).fit(x)
        scores = []
        for i, sample in enumerate(samples):
            partial = KMeans(k, n_init=10, random_state=SEED + i + 1).fit(x[sample])
            scores.append(adjusted_rand_score(km.labels_, partial.predict(x)))
        rows.append(
            {
                "k": k,
                "inertia": km.inertia_,
                "silhouette": round(float(silhouette_score(x, km.labels_)), 12),
                "stability_mean_ari": np.mean(scores),
                "stability_range": [min(scores), max(scores)],
            }
        )
        if k == 3:
            cross = pd.crosstab(birds.species, km.labels_)
            gentoo = cross.loc["Gentoo"].idxmax()
            detail = {
                "ari": adjusted_rand_score(birds.species, km.labels_),
                "counts": cross.to_dict("index"),
                "gentoo_cluster": int(gentoo),
                "gentoo_outside": int(cross.loc["Gentoo"].sum() - cross.loc["Gentoo", gentoo]),
                "other_inside": int(cross[gentoo].sum() - cross.loc["Gentoo", gentoo]),
            }
    return {
        "metrics": rows,
        "k3": detail,
        "subsample_fraction": 0.8,
        "subsamples": len(samples),
        "highest_silhouette_k": max(rows, key=lambda r: r["silhouette"])["k"],
        "highest_stability_k": max(rows, key=lambda r: r["stability_mean_ari"])["k"],
    }
