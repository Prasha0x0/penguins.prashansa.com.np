"""Paired validation on training birds, with one fixed holdout."""

from itertools import combinations
from statistics import NormalDist

import numpy as np
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.model_selection import RepeatedStratifiedKFold, StratifiedKFold, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

from .data import MEASURES, SEED

MODELS = {
    "Logistic regression": LogisticRegression(max_iter=1000),
    "Nearest neighbours": KNeighborsClassifier(n_neighbors=5),
    "RBF SVM": SVC(),
    "Decision tree": DecisionTreeClassifier(max_depth=4, random_state=SEED),
    "Random forest": RandomForestClassifier(n_estimators=300, random_state=SEED),
}
VERSIONS = {"full": ["island", "sex"], "without_island": ["sex"], "measurements": []}


def wilson(correct, n):
    z = NormalDist().inv_cdf(0.975)
    p = correct / n
    centre = p + z * z / (2 * n)
    half = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [
        max(0, (centre - half) / (1 + z * z / n)),
        1.0 if correct == n else min(1, (centre + half) / (1 + z * z / n)),
    ]


def prepare(model, categories, historical=False):
    tree = model == "Decision tree" and not historical
    numbers = MEASURES if tree else [*MEASURES, "bill_ratio"]
    blocks = [("numeric", "passthrough" if tree else StandardScaler(), numbers)]
    if categories:
        blocks.append(("categories", OneHotEncoder(handle_unknown="ignore"), categories))
    return make_pipeline(ColumnTransformer(blocks), clone(MODELS[model]))


def legacy_input(birds):
    """Reconstruct the earlier sex inputs from the documented rule."""
    frame = birds.copy()
    known = frame[frame.sex != "unknown"]
    midpoints = known.groupby(["species", "sex"]).body_mass_g.median().unstack().mean(axis=1)
    missing = frame.sex == "unknown"
    frame.loc[missing, "sex"] = np.where(
        frame.loc[missing, "body_mass_g"] >= frame.loc[missing, "species"].map(midpoints),
        "male",
        "female",
    )
    return frame


def first_split_audit(birds, train, test):
    """Reconstruct the earlier comparison with preprocessing and folds held fixed."""
    old = legacy_input(birds)
    folds = list(
        StratifiedKFold(5, shuffle=True, random_state=SEED).split(train, birds.species.iloc[train])
    )
    rows = []
    for model in MODELS:
        row = {"model": model}
        for label, frame in [("before", old), ("after", birds)]:
            pipe = prepare(model, VERSIONS["full"], historical=True)
            correct = []
            for a, b in folds:
                pipe.fit(frame.iloc[train[a]], frame.species.iloc[train[a]])
                correct.append(
                    int((pipe.predict(frame.iloc[train[b]]) == frame.species.iloc[train[b]]).sum())
                )
            pipe.fit(frame.iloc[train], frame.species.iloc[train])
            row[label] = {
                "cv_correct": sum(correct),
                "cv_mean": np.mean([n / len(b) for n, (_, b) in zip(correct, folds)]),
                "test_correct": int(
                    (pipe.predict(frame.iloc[test]) == frame.species.iloc[test]).sum()
                ),
            }
        row["cv_change_birds"] = row["after"]["cv_correct"] - row["before"]["cv_correct"]
        rows.append(row)
    return rows


def fit_models(birds):
    y = birds.species.to_numpy()
    train, test = train_test_split(np.arange(len(y)), test_size=0.25, stratify=y, random_state=SEED)
    cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=20, random_state=SEED)
    folds = list(cv.split(train, y[train]))
    rows, paired = [], []
    for version, categories in VERSIONS.items():
        per_model = {}
        for model in MODELS:
            pipe = prepare(model, categories)
            correct = []
            for a, b in folds:
                pipe.fit(birds.iloc[train[a]], y[train[a]])
                correct.append(int((pipe.predict(birds.iloc[train[b]]) == y[train[b]]).sum()))
            repeat = np.array(correct).reshape(-1, 5).sum(axis=1)
            per_model[model] = repeat
            pipe.fit(birds.iloc[train], y[train])
            pred = pipe.predict(birds.iloc[test])
            hits = int((pred == y[test]).sum())
            rows.append(
                {
                    "model": model,
                    "features": version,
                    "correct_per_fold": correct,
                    "correct_per_repeat": repeat.tolist(),
                    "cv_accuracy": repeat.mean() / len(train),
                    "cv_errors_range": [
                        int(len(train) - max(repeat)),
                        int(len(train) - min(repeat)),
                    ],
                    "test_correct": hits,
                    "test_accuracy": hits / len(test),
                    "test_f1_macro": f1_score(y[test], pred, average="macro"),
                    "test_ci95": wilson(hits, len(test)),
                }
            )
            if model == "Decision tree" and version == "measurements":
                lab_tree = pipe.steps[-1][1]
        for a, b in combinations(per_model, 2):
            delta = per_model[a] - per_model[b]
            paired.append(
                {
                    "features": version,
                    "first": a,
                    "second": b,
                    "correct_difference_per_repeat": delta.tolist(),
                    "mean_difference": delta.mean(),
                }
            )
    return {
        "training_n": len(train),
        "test_n": len(test),
        "folds": 5,
        "repeats": 20,
        "train_ids": birds.id.iloc[train].tolist(),
        "test_ids": birds.id.iloc[test].tolist(),
        "fold_sizes": [len(b) for _, b in folds],
        "rows": rows,
        "paired_differences": paired,
        "sex_audit": first_split_audit(birds, train, test),
    }, lab_tree
