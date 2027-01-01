"""Animates modelled characters: python animate.py <collection folder> <out folder> [id ...] [--rows idle,waving] [--samples 10] [--px 104]

Reads <collection>/cast.py (the models) and, if there, <collection>/moves.py (what each character does its own way).
Writes <out>/<id>/<row>-<frame>.png, every frame through the same camera, so nothing jumps between frames.
Frames that exist are kept, so a stopped run goes on where it was; a character whose own code in cast.py or moves.py
has changed since is rendered again from the start. After changing the kit itself (toy.py, rig.py): --redo.
Then: python sheet.py <collection folder> <out folder> <packs folder> [id ...]
"""
import argparse
import hashlib
import importlib.util
import inspect
import sys
import time
import traceback
from pathlib import Path

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("collection", type=Path)
p.add_argument("out", type=Path)
p.add_argument("ids", nargs="*")
p.add_argument("--rows", default="")
p.add_argument("--frames", default="", help="only these frame numbers, e.g. 0,3")
p.add_argument("--samples", type=int, default=10)
p.add_argument("--px", type=int, default=104, help="pixels per unit; a character is about 2 units tall")
p.add_argument("--threads", type=int, default=0)
p.add_argument("--redo", action="store_true", help="also frames that exist")
a = p.parse_args()
sys.path[:0] = [str(Path(__file__).resolve().parent), str(a.collection.resolve())]
import bpy  # noqa: E402
import cast  # noqa: E402
import rig  # noqa: E402
import toy  # noqa: E402

moves = None
if importlib.util.find_spec("moves"):
    import moves


def source(name):
    """A mark of what this character looks like: its own functions and the picture size."""
    fs = [f for f in (getattr(cast, name), moves and getattr(moves, name, None)) if f]
    return hashlib.sha256(f"{a.px} {''.join(map(inspect.getsource, fs))}".encode()).hexdigest()[:16]


rows = a.rows.split(",") if a.rows else list(rig.FRAMES)
size = tuple(int(v * a.px) for v in toy.WINDOW)
bad = 0
for name in a.ids or sorted(f.stem for f in a.collection.glob("*.json")):
    out = a.out / name; out.mkdir(parents=True, exist_ok=True); t0 = time.time(); n = 0
    mark, stale = out / "source.txt", False
    drawn = None if a.redo and not a.rows and not a.frames else next(out.glob("*-?.png"), None)
    if drawn and (had := bpy.data.images.load(str(drawn.resolve())).size[:]) != size:
        bad += 1; print(f"FAIL {name}: its frames are {had[0]} px wide, --px {a.px} makes {size[0]}; use --px {round(had[0] / toy.WINDOW[0])}"); continue
    if not a.rows and not a.frames:
        stale = mark.exists() and mark.read_text() != source(name)
        if stale: [f.unlink() for f in out.glob("*-?.png")]; print(name, "changed: all frames again", flush=True)
        mark.write_text(source(name))
    for row in rows:
        for i in range(rig.FRAMES[row]):
            f = out / f"{row}-{i}.png"
            if (a.frames and str(i) not in a.frames.split(",")) or (f.exists() and not a.redo): continue
            try:
                toy.reset()
                if a.threads: bpy.context.scene.render.threads_mode = "FIXED"; bpy.context.scene.render.threads = a.threads
                pose = rig.row(row, i)
                own = moves and getattr(moves, name, None)
                if own: own(pose, row, i)
                elif row == "special": raise ValueError("no special in moves.py")
                rig.pose(pose); view = getattr(cast, name)()
                if pose.fx.get("after"): pose.fx["after"]()
                toy.shoot(str(f.resolve()), size=size, samples=a.samples, window=toy.WINDOW, top=view["top"], neck=view.get("neck")); n += 1
            except Exception:
                bad += 1; print("FAIL", name, row, i); traceback.print_exc()
    print(name, n, "frames", round(time.time() - t0, 1), "s", flush=True)
sys.exit(1 if bad else 0)
