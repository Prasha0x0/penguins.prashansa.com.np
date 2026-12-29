"""Draw both figures from the same estimates and nodes that the lab reads."""

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from .data import ROOT, SPECIES

STYLE = {"Adelie": ("#16738b", "o"), "Chinstrap": ("#ae581e", "^"), "Gentoo": ("#704385", "s")}
LABEL = {
    "bill_length_mm": "Bill length",
    "bill_depth_mm": "Bill depth",
    "flipper_length_mm": "Flipper length",
    "body_mass_g": "Mass",
}


def regression(axis, line, color):
    ends = np.array(line["x_range"])
    axis.plot(ends, ends * line["slope"] + line["intercept"], color=color, lw=2.5)


def figures(birds, simpson, tree):
    out = ROOT / "figures"
    out.mkdir(exist_ok=True)
    pair = simpson["pairs"][0]
    fig, axes = plt.subplots(
        1, 2, sharex=True, sharey=True, figsize=(11, 4.4), layout="constrained"
    )
    for species in SPECIES:
        b = birds[birds.species == species]
        color, shape = STYLE[species]
        axes[0].scatter(b.bill_length_mm, b.bill_depth_mm, color="#84959b", alpha=0.5, s=13)
        axes[1].scatter(
            b.bill_length_mm,
            b.bill_depth_mm,
            color=color,
            marker=shape,
            s=15,
            label=species,
            alpha=0.65,
        )
        regression(axes[1], pair["species"][species], color)
    regression(axes[0], pair["pooled"], "#162e3a")
    axes[0].set_title("All measured birds")
    axes[1].set_title("The same birds, by species")
    axes[0].set_ylabel("Bill depth (mm)")
    for ax in axes:
        ax.set_xlabel("Bill length (mm)")
        ax.spines[["top", "right"]].set_visible(False)
    axes[1].legend(frameon=False)
    fig.savefig(out / "bill-lines.png", dpi=150)
    plt.close(fig)

    nodes = tree["nodes"]
    fig, ax = plt.subplots(figsize=(16, 7), layout="constrained")
    ax.set_axis_off()
    pos = {}
    leaves = []

    def place(idx, depth=0):
        node = nodes[idx]
        if "left" in node:
            x = (place(node["left"], depth + 1) + place(node["right"], depth + 1)) / 2
        else:
            x = len(leaves)
            leaves.append(idx)
        pos[idx] = (x, -depth)
        return x

    place(0)
    for idx, (x, y) in pos.items():
        node = nodes[idx]
        if "feature" in node:
            name = node["feature"]
            unit = "g" if name == "body_mass_g" else "mm"
            title = f"{LABEL[name]} ≤ {node['threshold']:.2f} {unit}?"
            for child, answer in [(node["left"], "yes"), (node["right"], "no")]:
                cx, cy = pos[child]
                ax.plot([x, cx], [y, cy], color="#697d81", zorder=0)
                ax.text((x + cx) / 2, (y + cy) / 2, answer, ha="center", backgroundcolor="white")
        else:
            title = node["species"]
        counts = " / ".join(str(n) for n in node["counts"])
        ax.text(
            x,
            y,
            f"{title}\n{counts}",
            ha="center",
            va="center",
            fontsize=9,
            bbox=dict(boxstyle="round,pad=0.45", fc="#eff5f4", ec="#59777e"),
        )
    ax.margins(x=0.12, y=0.15)
    ax.set_title("Measurements-only tree    |    Counts in each node: Adelie / Chinstrap / Gentoo")
    fig.savefig(out / "decision-tree.png", dpi=135)
    plt.close(fig)
