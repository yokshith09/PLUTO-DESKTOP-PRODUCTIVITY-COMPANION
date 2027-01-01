"""Frames to a pack: python sheet.py <collection folder> <frames folder> <packs folder> [id ...]

All frames of a character share one scale and one place, taken from the whole set, so the pet never jumps or
changes size between rows. Writes <packs>/<id>/{pet.json, pluto.json, spritesheet.webp, special.webp} and
<frames>/<id>/qa.png, then runs the pack check (skills/pluto-character/scripts/pack.py).
"""
import json
import math
import sys
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve()
sys.path[:0] = [str(HERE.parents[5] / "skills/pluto-character/scripts")]
import align  # noqa: E402
import pack  # noqa: E402

SPECIAL, EDGE = 8, 3


def box(im): return im.getchannel("A").point(lambda v: 255 if v > align.ALPHA_MIN else 0).getbbox()


def cells(folder, warn):
    """Every frame in its cell. One size and one place for the whole character, set by the nine rows; a special frame that is
    too wide is centred, then made a little smaller, on its own, so one big move never shrinks the pet."""
    frames = {row: [Image.open(folder / f"{row}-{i}.png").convert("RGBA") for i in range(n)] for row, n in [*pack.ROWS, ("special", SPECIAL)]}
    sizes = {f.size for fs in frames.values() for f in fs}
    if len(sizes) > 1: raise SystemExit(f"{folder.name}: frames of different sizes {sorted(sizes)}; render them all with the same --px")
    W, H = align.CELL_W, align.CELL_H; wide, high = W - 2 * EDGE, align.BASELINE - EDGE
    boxes = {row: [box(f) for f in fs] for row, fs in frames.items()}
    ground = max(b[3] for b in boxes["idle"]); tall = max(ground - b[1] for b in boxes["idle"]); middle = frames["idle"][0].width / 2
    regular = [(f"{row} {i + 1}", b) for row, bs in boxes.items() if row != "special" for i, b in enumerate(bs)]
    # an arm held out to one side moves the pet over a little instead of making it small
    left, right = min(b[0] for _, b in regular), max(b[2] for _, b in regular)
    shift = max(-tall * .09, min(tall * .09, (left + right) / 2 - middle)); mid = middle + shift
    k, why = align.TARGET_H / tall, "the standard height"
    for name, b in regular:
        for limit, what in ((wide / 2 / max(mid - b[0], b[2] - mid), "width"), (high / (ground - b[1]), "headroom")):
            if limit < k: k, why = limit, f"{what} of {name}"
    out = {}
    for row, fs in frames.items():
        out[row] = []
        for i, f in enumerate(fs):
            b, size, x, y = boxes[row][i], k, mid, ground
            if row == "special":
                size = min(k, wide / (b[2] - b[0]), high / (ground - b[1])); x = min(max(mid, b[2] - wide / 2 / size), b[0] + wide / 2 / size)
                if size < k * .75: warn.append(f"special {i + 1} is {size / k:.0%} of the pet's size to fit its cell; make the move smaller")
                y = max(ground, b[3] - (H - EDGE - align.BASELINE) / size)
            elif row != "jumping":   # a foot swung towards the camera hangs below the ground line: keep all feet on it
                y = b[3] + max(-1 / k, min(1 / k, ground - b[3]))
            # one resampling step straight into the cell, premultiplied so edges stay clean
            a = f.convert("RGBa").transform((W * 2, H * 2), Image.AFFINE, (1 / size / 2, 0, x - W / 2 / size, 0, 1 / size / 2, y - align.BASELINE / size), Image.BICUBIC)
            out[row].append(a.resize((W, H), Image.LANCZOS).convert("RGBA"))
    return out, k, why, tall * k


def main():
    col, frames, packs = map(Path, sys.argv[1:4]); bad = 0
    for pid in sys.argv[4:] or sorted(f.stem for f in col.glob("*.json")):
        brief = json.loads((col / f"{pid}.json").read_text(encoding="utf-8")); warn = []
        out, k, why, tall = cells(frames / pid, warn); folder = packs / pid; folder.mkdir(parents=True, exist_ok=True)
        sheet = Image.new("RGBA", pack.SHEET, (0, 0, 0, 0))
        for r, (row, _) in enumerate(pack.ROWS):
            for c, cell in enumerate(out[row]): sheet.paste(cell, (c * align.CELL_W, r * align.CELL_H))
        strip = Image.new("RGBA", (align.CELL_W * SPECIAL, align.CELL_H), (0, 0, 0, 0))
        for c, cell in enumerate(out["special"]): strip.paste(cell, (c * align.CELL_W, 0))
        sheet.save(folder / "spritesheet.webp", "WEBP", quality=92, alpha_quality=100, method=6); strip.save(folder / "special.webp", "WEBP", quality=92, alpha_quality=100, method=6)
        (folder / "pet.json").write_text(json.dumps({"id": pid, "displayName": brief["name"], "description": f"{brief['name']}, {brief['kind']}", "spritesheetPath": "spritesheet.webp"}, indent=2) + "\n", encoding="utf-8")
        sp = {n: brief["special"][n] for n in ("name", "pose", "line", "trigger", "every")}
        (folder / "pluto.json").write_text(json.dumps({"reactions": brief["reactions"], "special": sp}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        qa = Image.new("RGB", (sheet.width, sheet.height + align.CELL_H), "#c9d2e4"); qa.paste(sheet, (0, 0), sheet); qa.paste(strip, (0, sheet.height), strip); qa.save(frames / pid / "qa.png")
        problems = pack.check(folder) + warn; bad += bool(problems)
        print(f"{pid}: {'OK' if not problems else 'NOT READY'}, {tall:.0f} px tall (limited by {why}), {sum(f.stat().st_size for f in folder.iterdir()) // 1024} KB")
        for p in problems: print("  -", p)
    return 1 if bad else 0


if __name__ == "__main__": sys.exit(main())
