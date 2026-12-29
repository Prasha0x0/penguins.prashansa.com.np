"""Read the two public tables and compare birds within each species in file order."""

from pathlib import Path
import hashlib

import pandas as pd
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
MEASURES = ["bill_length_mm", "bill_depth_mm", "flipper_length_mm", "body_mass_g"]
SPECIES = ["Adelie", "Chinstrap", "Gentoo"]
SEED = 42


def read_birds():
    source = pd.read_csv(ROOT / "data/penguins_size.csv")
    source = source.rename(columns=lambda name: name.replace("culmen", "bill"))
    reference = pd.read_csv(ROOT / "data/palmerpenguins.csv")
    keys = ["species", "within_species"]
    for table in [source, reference]:
        table["within_species"] = table.groupby("species").cumcount()
    aligned = reference.set_index(keys).loc[source.set_index(keys).index].reset_index()
    assert len(aligned) == len(source) == len(reference)
    raw_sex = source.sex.copy()
    source["sex"] = source.sex.replace(".", np.nan).str.lower().fillna("unknown")
    aligned["sex"] = aligned.sex.fillna("unknown")
    columns = ["species", "island", *MEASURES, "sex"]
    differences = {
        col: int(
            (~(source[col].eq(aligned[col]) | (source[col].isna() & aligned[col].isna()))).sum()
        )
        for col in columns
    }
    blank = source[MEASURES].isna().all(axis=1)
    birds = source.loc[~blank].copy()
    if birds[MEASURES].isna().any().any():
        raise ValueError("A partially measured bird needs review.")
    birds["id"] = birds.index + 1
    birds["bill_ratio"] = birds.bill_length_mm / birds.bill_depth_mm
    audit = {
        "rows": len(source),
        "measured": len(birds),
        "excluded_ids": (source.index[blank] + 1).tolist(),
        "missing_sex_measured": {
            "NA": int(raw_sex[~blank].isna().sum()),
            ".": int((raw_sex[~blank] == ".").sum()),
        },
        "differences_after_alignment": differences,
        "species_order_input": source.species.unique().tolist(),
        "species_order_reference": reference.species.unique().tolist(),
        "reference_only_columns": ["year"],
        "reference_years": sorted(reference.year.unique().tolist()),
        "sha256": {
            p.name: hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted((ROOT / "data").glob("*.csv"))
        },
        "species_counts": birds.species.value_counts().to_dict(),
        "island_counts": pd.crosstab(birds.island, birds.species).to_dict("index"),
    }
    return birds, audit
