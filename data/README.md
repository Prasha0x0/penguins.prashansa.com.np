# Palmer Archipelago penguin measurements

I use the [size table distributed by Parul Pandey](https://www.kaggle.com/datasets/parulpandey/palmer-archipelago-antarctica-penguin-data). The observations come from adult penguins sampled near Palmer Station in the 2007, 2008 and 2009 seasons. The old heading *culmen* means the upper ridge of the bill. I use *bill length* and *bill depth* throughout the analysis.

| Local file | Source | SHA-256 |
| --- | --- | --- |
| penguins_size.csv | Size table, preserved as supplied | aa728597b2228a2637e39c6f08e40a80971f4cdac7faf7bc21ff4481ee3e3ae9 |
| palmerpenguins.csv | [Package CSV at a fixed revision](https://raw.githubusercontent.com/allisonhorst/palmerpenguins/8957207b78d6ccd1b4654a9dd9c9041b657478ab/inst/extdata/penguins.csv) | f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93 |

I checked the package copy on 2026-12-29. Both files describe the same 344 records on their shared fields. I matched rows in their original order within each species because the files put the species in different orders. The package adds the observation year, renames the bill columns, uses lowercase sex labels and records one dot as missing. After normalizing those differences every shared value agrees, including missing measurements. The tables lack individual identifiers. The analysis uses the one-based data row of the size table as a stable local ID. The [computed comparison](../results/data.json) includes hashes, counts and the number of differences per column.

Gorman KB, Williams TD and Fraser WR (2014), *Ecological Sexual Dimorphism and Environmental Variability within a Community of Antarctic Penguins (Genus Pygoscelis)*. [PLOS ONE, doi:10.1371/journal.pone.0090081](https://doi.org/10.1371/journal.pone.0090081).

Horst AM, Hill AP and Gorman KB (2020), *palmerpenguins: Palmer Archipelago (Antarctica) penguin data*. [Package citation, doi:10.5281/zenodo.3960218](https://doi.org/10.5281/zenodo.3960218).

The data are [CC0](https://creativecommons.org/publicdomain/zero/1.0/), as documented in the [package licence statement](https://github.com/allisonhorst/palmerpenguins/blob/8957207b78d6ccd1b4654a9dd9c9041b657478ab/README.md#license).
