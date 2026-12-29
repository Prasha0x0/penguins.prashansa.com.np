import hashlib
import json
from itertools import combinations
import subprocess

import numpy as np
import pytest
from sklearn.tree import DecisionTreeClassifier
from scipy.spatial.distance import cdist

from penguins.data import MEASURES, ROOT, SEED, SPECIES, read_birds
from penguins.lab import fixtures, tree_data


def result(name):
    return json.loads((ROOT / "results" / f"{name}.json").read_text())


def test_inputs_and_exports():
    birds, audit = read_birds()
    assert audit == result("data")
    assert (audit["rows"], len(birds)) == (344, 342)
    assert audit["missing_sex_measured"] == {"NA": 8, ".": 1}
    assert not any(audit["differences_after_alignment"].values())
    assert audit["island_counts"]["Torgersen"] == {"Adelie": 51, "Chinstrap": 0, "Gentoo": 0}
    for name, digest in audit["sha256"].items():
        assert hashlib.sha256((ROOT / "data" / name).read_bytes()).hexdigest() == digest
        assert digest in (ROOT / "data/README.md").read_text()
    for file in (ROOT / "results").glob("*.json"):
        assert file.read_bytes() == (ROOT / "site/src/data" / file.name).read_bytes()


def test_lines():
    pairs = result("simpson")["pairs"]
    assert [(p["x"], p["y"]) for p in pairs] == list(combinations(MEASURES, 2))
    assert [p["turns_around"] for p in pairs] == [True, False, False, True, True, False]
    bill = pairs[0]
    assert round(bill["pooled"]["r"], 3) == -0.235
    assert [round(bill["species"][s]["r"], 3) for s in SPECIES] == [0.391, 0.654, 0.643]
    for p in pairs:
        for line in [p["pooled"], *p["species"].values()]:
            for key in ("r", "slope"):
                low, high = line[key + "_ci95"]
                assert low <= line[key] <= high


def test_model_counts_and_intervals():
    m = result("models")
    assert len(set(m["train_ids"])) == m["training_n"] == 256
    assert len(set(m["test_ids"])) == m["test_n"] == 86
    assert set(m["train_ids"]).isdisjoint(m["test_ids"])
    assert len(m["rows"]) == 15
    assert (m["folds"], m["repeats"]) == (5, 20)
    assert len(m["paired_differences"]) == 30
    assert sum(round(row["before"]["cv_mean"], 4) == 0.9922 for row in m["sex_audit"]) == 4
    for row in m["rows"]:
        repeat = np.array(row["correct_per_fold"]).reshape(20, 5).sum(axis=1)
        np.testing.assert_array_equal(repeat, row["correct_per_repeat"])
        assert repeat.mean() / 256 == pytest.approx(row["cv_accuracy"])
        low, high = row["test_ci95"]
        assert low <= row["test_accuracy"] <= high + 1e-14
        if row["test_correct"] == 86:
            assert round(low * 100, 1) == 95.7


def test_cluster_counts():
    c = result("clusters")
    assert [row["k"] for row in c["metrics"]] == list(range(2, 7))
    assert c["highest_silhouette_k"] == c["highest_stability_k"] == 2
    assert round(c["k3"]["ari"], 3) == 0.793
    assert c["k3"]["gentoo_outside"] == c["k3"]["other_inside"] == 0


def test_reference_geometry():
    birds, _ = read_birds()
    lab = result("lab")
    assert [b["id"] for b in lab["birds"]] == birds.id.tolist()
    z = (birds[MEASURES].to_numpy() - lab["distance"]["mean"]) / lab["distance"]["scale"]
    distances = cdist(z, z)
    np.fill_diagonal(distances, np.inf)
    assert lab["distance"]["threshold"] == pytest.approx(np.quantile(distances.min(axis=1), 0.95))
    for species in SPECIES:
        for key in MEASURES:
            assert lab["means"][species][key] == pytest.approx(
                birds[birds.species == species][key].mean()
            )
    species = birds.species.to_numpy()
    distances[species[:, None] == species] = np.inf
    expected = birds.id.iloc[np.argsort(distances.min(axis=1), kind="stable")[:3]].tolist()
    assert [b["id"] for b in lab["hardest"]] == expected
    assert set(expected) <= set(result("models")["train_ids"])


def test_fitted_tree_and_typescript():
    birds, _ = read_birds()
    m = result("models")
    train = birds.set_index("id").loc[m["train_ids"]]
    test = birds.set_index("id").loc[m["test_ids"]]
    estimator = DecisionTreeClassifier(max_depth=4, random_state=SEED).fit(
        train[MEASURES].to_numpy(), train.species
    )
    tree = result("tree")
    assert tree_data(estimator) == tree
    assert {node["feature"] for node in tree["nodes"] if "feature" in node} == set(MEASURES)
    row = next(
        r for r in m["rows"] if r["model"] == "Decision tree" and r["features"] == "measurements"
    )
    assert (estimator.predict(test[MEASURES].to_numpy()) == test.species).sum() == row[
        "test_correct"
    ]
    assert fixtures(estimator, birds) == json.loads((ROOT / "tests/fixtures/tree.json").read_text())
    subprocess.run(["node", str(ROOT / "tests/tree-parity.ts")], check=True)


def test_published_tables_and_claims():
    readme = (ROOT / "README.md").read_text()
    bill = result("simpson")["pairs"][0]
    for name, line in {"All": bill["pooled"], **bill["species"]}.items():
        cells = [name, str(line["n"])]
        for key in ("r", "slope"):
            low, high = line[key + "_ci95"]
            cells.append(f"{line[key]:.3f} ({low:.3f} to {high:.3f})")
        assert "| " + " | ".join(cells) + " |" in readme
    rows = result("models")["rows"]
    for name in dict.fromkeys(row["model"] for row in rows):
        cells = [name]
        for row in rows:
            if row["model"] == name:
                low, high = row["cv_errors_range"]
                cells.append(f"{row['cv_accuracy']:.2%}, {low} to {high} errors")
        assert "| " + " | ".join(cells) + " |" in readme
    for row in result("clusters")["metrics"]:
        assert (
            f"| {row['k']} | {row['inertia']:.1f} | {row['silhouette']:.3f} | "
            f"{row['stability_mean_ari']:.3f} |"
        ) in readme
    models = result("models")
    assert all(r["test_correct"] == 86 for r in rows if r["features"] == "full")
    assert all(
        r["cv_change_birds"] == 0 and r["before"]["test_correct"] == r["after"]["test_correct"]
        for r in models["sex_audit"]
    )
    delta = next(
        p["correct_difference_per_repeat"]
        for p in models["paired_differences"]
        if (p["features"], p["first"], p["second"]) == ("full", "Logistic regression", "RBF SVM")
    )
    assert (min(delta), max(delta), sum(delta)) == (-1, 2, 1)
    assert result("tree")["nodes"][0]["threshold"] == 206.5
