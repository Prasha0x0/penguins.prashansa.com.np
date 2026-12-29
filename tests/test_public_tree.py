"""Report filenames only if tracked release content includes a private marker."""

from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_public_tree():
    paths = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    names = {"HAND" + "OFF.md", "AGE" + "NTS.md", "CLA" + "UDE.md", ".e" + "nv"}
    prefixes = ("." + "agent", "." + "claude", ".en" + "v.", "sou" + "rce/")
    markers = [
        r"/ho" + r"me/[^ /]+/",
        r"(?<![A-Za-z0-9_])(?:C|E):" + r"\\",
        r"\b(?:hu" + r"b|do" + r"t\d+|lea" + r"d)\b",
        r"Co-Au" + r"thored-By:",
        r"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE " + r"KEY",
        r"(?:gh" + r"[pousr]_|github_" + r"pat_)[A-Za-z0-9_]{20,}",
        r"AK" + r"IA[A-Z0-9]{16}",
        r"s" + r"k-[A-Za-z0-9_-]{32,}",
        r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}",
        r"(?:created|generated|written) (?:by|with) (?:Chat" + r"GPT|Clau" + r"de|Co" + r"dex)",
    ]
    pattern = re.compile("|".join(markers), re.I)
    offenders = []
    for path in filter(None, paths):
        if any(
            part in names or part.startswith(prefixes) for part in Path(path).parts
        ) or path.startswith(prefixes):
            offenders.append(path)
            continue
        content = (ROOT / path).read_bytes()
        if b"\x00" not in content and pattern.search(content.decode("utf-8", errors="replace")):
            offenders.append(path)
    assert not offenders, offenders
