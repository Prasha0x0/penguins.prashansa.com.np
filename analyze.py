"""Run from the repository with uv run --locked python analyze.py."""

import argparse
import json
import shutil
import sys
from pathlib import Path

from threadpoolctl import threadpool_limits

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))
from penguins.associations import analyze_pairs
from penguins.clusters import cluster_report
from penguins.data import ROOT, read_birds
from penguins.lab import fixtures, lab_data, tree_data
from penguins.models import fit_models


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, default=lambda x: x.item(), indent=2, allow_nan=False) + "\n")


def export():
    dest = ROOT / "site/src/data"
    dest.mkdir(parents=True, exist_ok=True)
    for path in sorted((ROOT / "results").glob("*.json")):
        shutil.copyfile(path, dest / path.name)


def analyze():
    from penguins.figures import figures

    results = ROOT / "results"
    birds, audit = read_birds()
    simpson = analyze_pairs(birds)
    lab = lab_data(birds)
    clusters = cluster_report(birds)
    models, estimator = fit_models(birds)
    tree = tree_data(estimator)
    for name, data in [
        ("data", audit),
        ("simpson", simpson),
        ("lab", lab),
        ("clusters", clusters),
        ("models", models),
        ("tree", tree),
    ]:
        save(results / f"{name}.json", data)
    save(ROOT / "tests/fixtures/tree.json", fixtures(estimator, birds))
    figures(birds, simpson, tree)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["analyze", "export", "all"], default="all", nargs="?")
    args = parser.parse_args()
    if args.command != "export":
        with threadpool_limits(limits=1):
            analyze()
    if args.command != "analyze":
        export()
