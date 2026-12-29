from pathlib import Path
import subprocess


def test_film_timeline_and_assets():
    subprocess.run(["node", str(Path(__file__).with_name("film-timeline.ts"))], check=True)
