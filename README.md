![The fitted line falls across all birds and rises within each species.](figures/bill-lines.png)

# The line that turns around

[Live site](https://penguins.prashansa.com.np) · [WIA hub](https://wia.prashansa.com.np) · [Portfolio](https://prashansa.com.np)

Across 342 measured Palmer penguins, longer bills tend to be shallower. Within each species, longer bills tend to be deeper. I get both answers from the same birds. The Gentoo have relatively long, shallow bills. Pooling the species mixes those differences in average shape with the variation among birds of the same species. This reversal is an example of Simpson’s paradox. [Measurements](results/lab.json) · [Fitted lines](results/simpson.json)

| Birds | Count | Correlation (95% interval) | Slope in mm of depth per mm of length (95% interval) |
| --- | ---: | ---: | ---: |
| All | 342 | -0.235 (-0.326 to -0.144) | -0.085 (-0.121 to -0.051) |
| Adelie | 151 | 0.391 (0.234 to 0.528) | 0.179 (0.106 to 0.246) |
| Chinstrap | 68 | 0.654 (0.487 to 0.785) | 0.222 (0.148 to 0.299) |
| Gentoo | 123 | 0.643 (0.512 to 0.745) | 0.205 (0.166 to 0.248) |

I calculated Pearson’s correlation, which measures how closely the points follow a straight line, and fitted depth against length by least squares. For each interval I resampled whole birds with replacement 4,000 times, within the group shown. The middle 95% of estimates gives the interval. These intervals treat birds as independent. They describe uncertainty for each fit separately.

I fitted lines for all six pairs of measurements. The sign also reverses for bill depth against flipper length and bill depth against mass. Bill length against flipper length, bill length against mass, and flipper length against mass keep their direction. A reversal here means that all three within-species slopes point the other way from the pooled slope. [All six pairs and their intervals](results/simpson.json)

## Run the analysis

With Git, Node 26 and [uv](https://docs.astral.sh/uv/) installed, run these commands in a new directory.

```sh
git clone https://github.com/Prasha0x0/penguins.prashansa.com.np.git .
uv run --locked --python 3.12 python analyze.py
uv run --locked pytest -q
```

The analysis reads local CSVs. It regenerates the results, figures, tree fixtures and site data. To copy the results alone, run `uv run --locked python analyze.py export`. You can also open the notebook and choose **Run all**. [Colab notebook](https://colab.research.google.com/github/Prasha0x0/penguins.prashansa.com.np/blob/main/notebooks/penguins.ipynb)

## Open the field guide locally

From the repository root, run `npm --prefix site ci` with Node 26, then `npm --prefix site run dev`. Open the address Astro prints. Watch the camera rise above the colony, then drag the chart from one pooled fit to separate species fits. In the lab, a bird with your measurements stands beside its closest measured neighbour on the same scale.

To check the production site, run `npx playwright install --with-deps chromium` from `site/`, then `npm run verify` and `npm run interact`. The build writes the paper PDF to `site/dist/paper/penguins.pdf`. The verification suite also tests the redirect from the singular site address.

## Can a machine tell the species apart?

I kept 86 birds aside and used the other 256 for model comparison. The split and the folds preserve species proportions. Each of 20 repeats used five folds, with each training bird predicted once per repeat. The table gives mean accuracy and the smallest to largest number of mistakes per repeat. Every model saw the same folds. [Fold counts, paired differences and holdout scores](results/models.json)

| Model | Island and sex | Sex, without island | Measurements alone |
| --- | ---: | ---: | ---: |
| Logistic regression | 99.24%, 1 to 3 errors | 99.12%, 2 to 4 errors | 98.20%, 3 to 6 errors |
| Nearest neighbours | 98.87%, 1 to 6 errors | 98.73%, 1 to 6 errors | 98.32%, 1 to 7 errors |
| RBF SVM | 99.22%, 1 to 5 errors | 98.44%, 3 to 5 errors | 97.42%, 5 to 8 errors |
| Decision tree | 97.09%, 5 to 12 errors | 95.06%, 9 to 19 errors | 95.08%, 9 to 17 errors |
| Random forest | 99.18%, 1 to 4 errors | 98.11%, 3 to 7 errors | 97.71%, 4 to 8 errors |

In my reconstruction of the earlier five-fold comparison, four models tied at 99.22% to the reported precision. Each correctly classified 254 of 256 training birds across the folds. With repeated splits and all inputs, logistic regression and the RBF support vector machine differed by one extra correct prediction across 20 repeats in total. In individual repeats logistic regression ranged from one fewer correct to two more. These are repeated predictions on the same birds.

The earlier analysis used the species label and body mass to guess missing sex before splitting the data. That gave the input access to the answer. Eight measured birds have sex recorded as NA and one as a dot. I classify both codes as unknown. I reconstructed the earlier inputs and comparison. On the same folds and holdout, correcting the leak changed the number correct by zero for every model. The two records with no measurements are excluded. Every retained bird has all four measurements. [Cleaning counts](results/data.json) · [Before and after](results/models.json)

I standardize numerical inputs and encode categories inside each training fold. Logistic regression, nearest neighbours, the support vector machine and the forest also use the ratio of bill length to depth. The decision tree uses the four measurements in their original units, plus the categories available in its column. The reconstructed comparison holds preprocessing fixed on both sides to isolate the sex correction.

All five models with all inputs correctly classified 86 of 86 held-out birds. A 95% Wilson interval for that accuracy runs from 95.7% to 100%. Even a perfect score on this sample allows error in similar birds. It tells us little about a colony on another island. In the measurements-only comparison, the forest correctly classified 85 of 86. [Holdout intervals for every fit](results/models.json)

## Follow one tree

The measurements-only tree in the table asks first whether flipper length is at most 206.5 mm. On the shorter-flipper branch it asks about bill length. The fitted tree can ask up to four questions. Each node shows how many training birds of each species reached it. Changing a lab slider follows this same tree. [Exported thresholds and counts](results/tree.json)

![Tree in millimetres and grams, with training counts at every split and leaf.](figures/decision-tree.png)

Island can supply an answer that has little to do with a bird’s shape. Among the measured birds, all Gentoo came from Biscoe and all Chinstrap from Dream. Both islands also had Adelie. Torgersen had only Adelie. The measurements-only column shows how well the models do without either island or sex. [Island counts](results/data.json)

## What do groups look like without names?

I grouped the birds by distance on the four standardized measurements. K-means minimizes inertia, the sum of squared distances to group centres. Silhouette measures how well each point fits its group compared with its nearest alternative group. For stability I refitted on 30 random subsets of 80% of the birds. I assigned all birds to the resulting centres and compared each partition with the full fit at the same group count. The adjusted Rand index (ARI) measures agreement between two partitions after accounting for chance. [Cluster results and cross table](results/clusters.json)

| Groups | Inertia | Mean silhouette | Mean stability (ARI) |
| ---: | ---: | ---: | ---: |
| 2 | 565.7 | 0.532 | 1.000 |
| 3 | 379.4 | 0.447 | 0.962 |
| 4 | 300.4 | 0.400 | 0.896 |
| 5 | 232.6 | 0.379 | 0.976 |
| 6 | 204.4 | 0.368 | 0.945 |

Inertia keeps falling as more centres become available. It supplies no clear reason to choose three. Among the counts tested, silhouette and stability both favour two. With three centres, the ARI against the recorded species is 0.793. One cluster contains all 123 measured Gentoo and no other birds. The other clusters mix Adelie and Chinstrap. [Species counts in each cluster](results/clusters.json)

## Measurements for the film and lab

The [bird records](results/lab.json) include local row IDs, species means, slider limits and all four measurements. The film can use real bill and flipper dimensions and scale body size from mass. Plumage and movement are illustrations.

For the distance warning, I subtract the reference mean and divide by the reference standard deviation on each axis. I take the Euclidean distance to the nearest measured bird. A point beyond the 95th percentile of the birds’ own nearest-neighbour distances is unusually far away. Each bird is excluded from its own reference distance. This describes the sample and does not establish what shapes are biologically possible.

For the three difficult presets, I use the birds with the closest neighbour of another species in that same space. The preset calculation searches the full set of measured birds, separately from the training split and model fit. All three presets were in the training split. The [TypeScript prediction function](src/penguins/tree.ts) returns the path, leaf, species and counts. The parity test compares it with scikit-learn on 1,000 seeded slider settings.

## Data and licence

Gorman, Williams and Fraser (2014) describe the field study in *PLOS ONE*. Horst, Hill and Gorman distributed the data in the palmerpenguins package. The observations are CC0. The code is MIT. [Data provenance, hashes and citations](data/README.md) · [Code licence](LICENSE) · [Cite this analysis](CITATION.cff)
