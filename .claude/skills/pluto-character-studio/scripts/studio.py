#!/usr/bin/env python3
"""Pluto Character Studio tools.

  studio.py check <brief.json> [more.json ...]     is the brief complete? do the characters in a set differ?
  studio.py prompt <brief.json> [--row idle|...|special]   the finished image prompt (no row: the base picture)
  studio.py size <picture> <out.png>               how it looks at 64, 96 and 128 px on light and dark desktops
  studio.py make <collection> <work> [id ...]      modelled characters, all the way: check the brief, render every frame,
                                                   pack, check. --packs <folder> (default <work>/packs), --jobs 2
  studio.py play <packs folder> <out.html> [id ...]  one page that plays every row and the special, to look at or to send

`size` needs Pillow. Rows, poses and moments come from skills/pluto-character, so there is one list.
"""
import argparse
import base64
import json
import os
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(REPO / "skills" / "pluto-character" / "scripts"))
import align  # noqa: E402
import pack  # noqa: E402
import prep  # noqa: E402

ROWS = dict(pack.ROWS)
MODEL = Path(__file__).resolve().parent / "model"
TEXT = ("id", "name", "kind", "silhouette", "body", "material", "face", "one_sided", "background")
LISTS = {"personality": 3, "recognise": 3, "never": 1}
HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
STYLE = ("Soft 3D render of a small collectible toy. One soft key light from the top-left, a thin warm rim light on the right edge. "
         "Large dark glossy eyes set wide apart and below the middle of the head, each with one big highlight top-left; small mouth close under the eyes; soft blush on the cheeks. "
         "Head about half of the height, short thick limbs, thick simple shapes, clean closed edge.")


def rgb(h: str) -> tuple[int, int, int]:
    return int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)


def far(a: tuple, b: tuple) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5


def check(b: dict) -> list[str]:
    """What is missing or wrong in one brief."""
    out = [f"{k}: write something" for k in TEXT if not str(b.get(k, "")).strip()]
    out += [f"{k}: needs {n}" for k, n in LISTS.items() if len([x for x in b.get(k) or [] if str(x).strip()]) < n]
    if not pack.ID_RE.match(str(b.get("id", ""))) or str(b.get("id")) != str(b.get("id")).lower():
        out.append("id: lowercase letters, digits, - _ .")
    colours = b.get("palette") or []
    if not 3 <= len(colours) <= 5:
        out.append("palette: three main colours and one accent (3 to 5 in all)")
    good = [c for c in colours if HEX.match(str(c.get("hex", "")))]
    if len(good) != len(colours):
        out.append("palette: every colour needs a hex value like #C98A4B")
    key = prep.KEYS.get(b.get("background", ""))
    if key is None:
        out.append(f"background: one of {', '.join(prep.KEYS)}")
    else:
        out += [f"background: {b['background']} is too close to {c.get('name')} {c['hex']}; it would be cut away" for c in good if far(rgb(c["hex"]), key) < 120]
    rows = b.get("rows") or {}
    out += [f"rows.{r}: say how this body does it" for r in ROWS if not str(rows.get(r, "")).strip()]
    out += [f"rows.{r}: there is no such row" for r in rows if r not in ROWS]
    for k, v in (b.get("reactions") or {}).items():
        if k not in pack.MOMENTS or v not in pack.POSES:
            out.append(f"reactions.{k}: not a known moment and pose")
    s = b.get("special") or {}
    if not 1 <= len(str(s.get("name", "")).strip()) <= 30:
        out.append("special.name: 1 to 30 characters")
    if not 1 <= len(str(s.get("line", "")).strip()) <= 80:
        out.append("special.line: 1 to 80 characters")
    if s.get("pose") not in pack.POSES:
        out.append("special.pose: not a known pose")
    if s.get("trigger") not in ("click", "tasks", "daily") or not 2 <= int(s.get("every") or 0) <= 50:
        out.append("special: trigger is click, tasks or daily, and every is 2 to 50")
    if len([f for f in s.get("frames") or [] if str(f).strip()]) != 8:
        out.append("special.frames: describe 8 frames")
    return out


def check_set(briefs: list[dict]) -> list[str]:
    """What makes two characters of one set too alike."""
    out = []
    for i, a in enumerate(briefs):
        for b in briefs[i + 1:]:
            pair = f"{a.get('id')} and {b.get('id')}"
            if a.get("id") == b.get("id"):
                out.append(f"{pair}: the same id")
            if (a.get("special") or {}).get("name") == (b.get("special") or {}).get("name"):
                out.append(f"{pair}: the same special")
            try:
                near = far(rgb(a["palette"][0]["hex"]), rgb(b["palette"][0]["hex"])) < 40
            except (KeyError, IndexError, ValueError):
                continue
            if near and a.get("material") == b.get("material"):
                out.append(f"{pair}: the same material and nearly the same main colour")
    return out


def identity(b: dict) -> str:
    colours = "; ".join(f"{c['name']} {c['hex']} ({c['where']})" for c in b["palette"])
    return (f"{b['name']}, an original character: {b['kind']}. {b['body']} Outline: {b['silhouette']} Material: {b['material']} Face: {b['face']} "
            f"Must be clearly visible: {'; '.join(b['recognise'])}. Colours: {colours}. On one side only: {b['one_sided']}.")


def prompt(b: dict, row: str | None = None) -> str:
    key = b["background"]
    rules = prep.RULES.format(key_name=key, key_hex=prep.hex_of(prep.KEYS[key]))
    avoid = "Avoid: " + "; ".join(b["never"]) + "."
    if row is None:
        return (f"Draw ONE picture of one toy: {identity(b)}\nMood: {', '.join(b['personality'])}. Standing or resting, facing the viewer, whole body visible, centred, with a wide margin.\n"
                f"Style: {STYLE}\n{avoid}\n\n{rules}")
    if row == "special":
        frames, what = 8, f"the special move \"{b['special']['name']}\": " + "; ".join(f"frame {i}: {f}" for i, f in enumerate(b["special"]["frames"], 1))
    else:
        frames, what = ROWS[row], f"{prep.ROW_BRIEFS[row][1]}. For this body: {b['rows'][row]}"
    return (f"Draw ONE wide picture: exactly {frames} frames side by side in one row, left to right, of the character in the attached base picture. Copy it exactly; do not redesign it.\n"
            f"The character: {identity(b)}\nThe {frames} frames show {what}.\n"
            f"One frame per equal slot, never touching the next slot, the same size in every frame, standing on one ground line{' except while in the air' if row == 'jumping' else ''}. Frame {frames} leads back into frame 1.\n"
            f"Style: {STYLE}\n{avoid}\n\n{rules}")


def cut(path: Path):
    """The character alone, trimmed, on a transparent ground."""
    from PIL import Image
    img = Image.open(path).convert("RGBA")
    if not align.has_transparency(img):
        img = align.remove_key(img, align.key_colour(img))
    box = align.bbox(img)
    if box is None:
        raise SystemExit("There is nothing in the picture after removing the background.")
    return img.crop(box)


def edge_contrast(img, ground: tuple[int, int, int]) -> float:
    """Share of the outline that differs clearly from the desktop behind it."""
    small = img.resize((max(1, round(img.width * 96 / img.height)), 96))
    px, a = small.convert("RGB").load(), small.getchannel("A").load()
    w, h = small.size
    seen = total = 0
    for y in range(h):
        for x in range(w):
            if a[x, y] < 200:
                continue
            if any(not (0 <= x + dx < w and 0 <= y + dy < h) or a[x + dx, y + dy] < 60 for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2))):
                total += 1
                seen += far(px[x, y], ground) > 60
    return seen / total if total else 0.0


GROUNDS = {"light": (250, 250, 252), "photo": (112, 138, 160), "dark": (18, 20, 28)}


def size_sheet(path: Path, out: Path) -> dict[str, float]:
    from PIL import Image
    img = cut(path)
    sizes = (64, 96, 128)
    wide = sum(round(img.width * s / img.height) + 24 for s in sizes) + 24
    sheet = Image.new("RGB", (wide * 4, 176), (255, 255, 255))
    marks = {}
    for i, (name, ground) in enumerate([*GROUNDS.items(), ("shape", (250, 250, 252))]):
        tile = Image.new("RGB", (wide, 176), ground)
        x = 24
        for s in sizes:
            small = img.resize((max(1, round(img.width * s / img.height)), s), Image.LANCZOS)
            if name == "shape":
                black = Image.new("RGBA", small.size, (20, 20, 24, 255))
                black.putalpha(small.getchannel("A"))
                small = black
            tile.paste(small, (x, 156 - s), small)
            x += small.width + 24
        if name != "shape":
            marks[name] = round(edge_contrast(img, ground), 2)
        sheet.paste(tile, (i * wide, 0))
    sheet.save(out)
    return marks


def make(collection: Path, work: Path, ids: list[str], packs: Path | None, jobs: int) -> int:
    """Every step for modelled characters, so none is forgotten. Run it again after a change: only what changed is rendered."""
    briefs = {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in sorted(collection.glob("*.json"))}
    ids = ids or list(briefs)
    missing = [i for i in ids if i not in briefs]
    wrong = [f"{i}: {p}" for i in ids if i in briefs for p in check(briefs[i])] + [f"{i}: no brief" for i in missing]
    code = {n: (collection / f"{n}.py").read_text(encoding="utf-8") if (collection / f"{n}.py").exists() else "" for n in ("cast", "moves")}
    wrong += [f"{i}: no function {i}() in {n}.py" for i in ids for n in code if not re.search(rf"^def {re.escape(i)}\(", code[n], re.M)]
    if wrong:
        print("Not started:\n  - " + "\n  - ".join(wrong))
        return 1
    frames = work / "frames"
    each = max(1, (os.cpu_count() or 2) // jobs)
    lanes = [ids[n::jobs] for n in range(jobs) if ids[n::jobs]]
    print(f"{len(ids)} characters, {len(ids) * (sum(ROWS.values()) + 8)} frames; frames that are done are kept", flush=True)
    runs = [subprocess.Popen([sys.executable, str(MODEL / "animate.py"), str(collection), str(frames), *lane, "--threads", str(each)]) for lane in lanes]
    if any([r.wait() for r in runs]):
        print("Rendering failed; see above. Fix it and run the same command again.")
        return 1
    return subprocess.run([sys.executable, str(MODEL / "sheet.py"), str(collection), str(frames), str(packs or work / "packs"), *ids]).returncode


def play(packs: Path, out: Path, ids: list[str]) -> None:
    """A single file with the characters moving, at the size and speed of the app."""
    app = (REPO / "src/features/character/SpritePet.tsx").read_text(encoding="utf-8")
    hold = [int(v) for v in re.search(r"SPECIAL_MS = \[([\d, ]+)\]", app)[1].split(",")]
    ms = {r: pack.LOOPS_MS[r] for r in ROWS}
    pets = []
    for d in sorted(p for p in packs.iterdir() if (p / "pet.json").exists() and (not ids or p.name in ids)):
        info = json.loads((d / "pluto.json").read_text(encoding="utf-8")) if (d / "pluto.json").exists() else {}
        url = lambda f: "data:image/webp;base64," + base64.b64encode((d / f).read_bytes()).decode()
        pets.append(dict(name=json.loads((d / "pet.json").read_text(encoding="utf-8"))["displayName"], sheet=url("spritesheet.webp"),
                         special=url("special.webp") if (d / "special.webp").exists() else None, move=info.get("special")))
    page = (MODEL.parent.parent / "templates/play.html").read_text(encoding="utf-8")
    data = json.dumps(dict(pets=pets, rows=[[r, n, ms[r]] for r, n in ROWS.items()], hold=hold), ensure_ascii=False).replace("</", "<\\/")
    out.write_text(page.replace("/*DATA*/null", data), encoding="utf-8")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check"); c.add_argument("briefs", nargs="+", type=Path)
    q = sub.add_parser("prompt"); q.add_argument("brief", type=Path); q.add_argument("--row", choices=[*ROWS, "special"])
    m = sub.add_parser("make"); m.add_argument("collection", type=Path); m.add_argument("work", type=Path); m.add_argument("ids", nargs="*"); m.add_argument("--packs", type=Path); m.add_argument("--jobs", type=int, default=2)
    y = sub.add_parser("play"); y.add_argument("packs", type=Path); y.add_argument("out", type=Path); y.add_argument("ids", nargs="*")
    z = sub.add_parser("size"); z.add_argument("picture", type=Path); z.add_argument("out", type=Path)
    a = p.parse_args()
    if a.cmd == "make":
        return make(a.collection, a.work, a.ids, a.packs, a.jobs)
    if a.cmd == "play":
        play(a.packs, a.out, a.ids)
        return 0
    if a.cmd == "size":
        marks = size_sheet(a.picture, a.out)
        print(a.out, *(f"{k}: {v:.0%} of the outline stands out{'' if v >= 0.6 else '  <- hard to see'}" for k, v in marks.items()), sep="\n")
        return 0
    if a.cmd == "prompt":
        b = json.loads(a.brief.read_text(encoding="utf-8"))
        problems = check(b)
        if problems:
            print("Finish the brief first:", *problems, sep="\n  ", file=sys.stderr)
            return 1
        print(prompt(b, a.row))
        return 0
    briefs = [json.loads(f.read_text(encoding="utf-8")) for f in a.briefs]
    problems = [f"{f.name}: {x}" for f, b in zip(a.briefs, briefs) for x in check(b)] + check_set(briefs)
    print(*(problems or [f"OK: {len(briefs)} brief{'s' if len(briefs) != 1 else ''} complete."]), sep="\n")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
