"""Renders modelled characters: python render.py <collection folder with cast.py> <out folder> [id ...] [--samples 96] [--scale 1.3]

Needs Python 3.13 with `pip install bpy==5.2.6 pillow` (Blender as a package, free, no account).
Writes <id>.png with a real transparent background, about a minute each on four cores.
"""
import argparse
import sys
import time
from pathlib import Path

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("collection", type=Path)
p.add_argument("out", type=Path)
p.add_argument("ids", nargs="*")
p.add_argument("--samples", type=int, default=96)
p.add_argument("--scale", type=float, default=1.3)
a = p.parse_args()
sys.path[:0] = [str(Path(__file__).resolve().parent), str(a.collection.resolve())]
import cast  # noqa: E402
import toy  # noqa: E402

a.out.mkdir(parents=True, exist_ok=True)
for name in a.ids or sorted(f.stem for f in a.collection.glob("*.json")):
    t = time.time()
    toy.reset()
    view = getattr(cast, name)()
    toy.shoot(str(a.out.resolve() / f"{name}.png"), size=(int(720 * a.scale), int(780 * a.scale)), samples=a.samples, **view)
    print(name, round(time.time() - t, 1), "s", flush=True)
