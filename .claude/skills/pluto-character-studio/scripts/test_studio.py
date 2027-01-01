"""python3 -m unittest discover -s .claude/skills/pluto-character-studio/scripts"""
import ast
import contextlib
import copy
import io
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

import studio

SKILL = Path(__file__).resolve().parent.parent
GOOD = {
    "id": "pebble", "name": "Pebble", "kind": "a small round stone", "personality": ["calm", "dry", "kind"], "recognise": ["round", "moss cap", "one chip"],
    "silhouette": "a ball with a tuft.", "body": "one ball.", "material": "smooth vinyl.", "face": "big eyes.", "one_sided": "nothing", "background": "magenta", "never": ["arms"],
    "palette": [{"name": "grey", "hex": "#8A8F98", "where": "body"}, {"name": "moss", "hex": "#5F8A4B", "where": "cap"}, {"name": "cream", "hex": "#F3E9D2", "where": "belly"}],
    "rows": {r: "rocks" for r in studio.ROWS}, "reactions": {"task-done": "jump"},
    "special": {"name": "Skip", "line": "Plip, plop.", "pose": "jump", "trigger": "click", "every": 5, "frames": [str(i) for i in range(8)]},
}


class Brief(unittest.TestCase):
    def test_a_full_brief_passes_and_the_empty_template_does_not(self):
        self.assertEqual(studio.check(GOOD), [])
        self.assertGreater(len(studio.check(json.loads((SKILL / "templates/brief.json").read_text()))), 5)

    def test_names_what_is_wrong(self):
        for change, word in [({"background": "green", "palette": [{"name": "lime", "hex": "#10F010", "where": ""}] * 3}, "cut away"), ({"rows": {**GOOD["rows"], "dancing": "x"}}, "no such row"),
                             ({"rows": {**GOOD["rows"], "failed": ""}}, "rows.failed"), ({"reactions": {"task-eaten": "jump"}}, "task-eaten"),
                             ({"special": {**GOOD["special"], "frames": ["1"]}}, "8 frames"), ({"special": {**GOOD["special"], "line": "x" * 81}}, "special.line")]:
            self.assertTrue(any(word in p for p in studio.check({**copy.deepcopy(GOOD), **change})), word)

    def test_two_characters_of_a_set_must_differ(self):
        self.assertTrue(studio.check_set([GOOD, {**GOOD, "id": "other"}]))

    def test_prompts_name_the_frames_and_the_background(self):
        self.assertIn("#FF00FF", studio.prompt(GOOD))
        for row, n in studio.ROWS.items():
            self.assertIn(f"exactly {n} frames", studio.prompt(GOOD, row))
        self.assertIn('"Skip"', studio.prompt(GOOD, "special"))

    def test_the_skill_lists_the_rows_the_app_plays(self):
        app = (studio.REPO / "src/features/character/SpritePet.tsx").read_text()
        rows = re.findall(r'^  "?([a-z-]+)"?: \{ row: (\d), frames: (\d)', app, re.M)
        self.assertEqual([(r, int(f)) for r, _, f in rows], list(studio.ROWS.items()))
        doc = (SKILL / "references/reactions-and-poses.md").read_text()
        for r, i, f in rows:
            self.assertIn(f"| {i} | `{r}` | {f} |", doc)


class Collections(unittest.TestCase):
    """The characters in the repository: a full brief, a picture that reads on any desktop, a model where there is a cast."""
    def test_every_character_has_a_complete_brief_and_a_transparent_picture(self):
        folders = sorted((studio.REPO / "desktop-pet-docs/design").glob("collection-*"))
        briefs = {f: json.loads(f.read_text(encoding="utf-8")) for d in folders for f in d.glob("*.json")}
        self.assertEqual(len(briefs), 20)
        self.assertEqual(studio.check_set(list(briefs.values())), [])
        for f, b in briefs.items():
            with self.subTest(b["id"]):
                self.assertEqual(studio.check(b), [])
                self.assertEqual(f.stem, b["id"])
                img = Image.open(f.parent / "base" / f"{b['id']}.webp").convert("RGBA")
                self.assertGreaterEqual(img.height, 500)
                self.assertEqual(img.getpixel((0, 0))[3], 0)
                cast = f.parent / "cast.py"
                if cast.exists():
                    self.assertIn(f"\ndef {b['id']}():", cast.read_text(encoding="utf-8"))

    def test_every_modelled_character_has_eight_frames_of_its_own_for_the_special(self):
        n = 0
        for moves in (studio.REPO / "desktop-pet-docs/design").glob("collection-*/moves.py"):
            tree = {f.name: f for f in ast.parse(moves.read_text(encoding="utf-8")).body if isinstance(f, ast.FunctionDef)}
            for brief in moves.parent.glob("*.json"):
                with self.subTest(brief.stem):
                    # [lambda: p, ..., lambda: p][i](): one entry for each frame, the last one calm
                    lists = [c.func.value for c in ast.walk(tree[brief.stem]) if isinstance(c, ast.Call) and isinstance(c.func, ast.Subscript) and isinstance(c.func.value, ast.List)]
                    self.assertEqual([len(x.elts) for x in lists], [8]); n += 1
        self.assertEqual(n, 20)


class Make(unittest.TestCase):
    def test_make_refuses_to_start_on_a_character_that_is_not_ready(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d); (d / "pebble.json").write_text(json.dumps(GOOD)); out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(studio.make(d, d / "work", [], None, 1), 1)
                (d / "cast.py").write_text("def pebble():\n    pass\n")
                self.assertEqual(studio.make(d, d / "work", ["rock"], None, 1), 1)
            self.assertIn("pebble: no function pebble() in cast.py", out.getvalue())
            self.assertIn("rock: no brief", out.getvalue())

    def test_frames_become_a_pack_of_one_size_even_when_the_special_is_wide(self):
        """Frames as animate.py writes them (no Blender needed): a walk whose foot hangs low, a special wider than a cell."""
        with tempfile.TemporaryDirectory() as d:
            d = Path(d); (d / "c").mkdir(); (d / "c/pebble.json").write_text(json.dumps(GOOD)); f = d / "frames/pebble"; f.mkdir(parents=True)
            for row, n in [*studio.ROWS.items(), ("special", 8)]:
                for i in range(n):
                    im = Image.new("RGBA", (364, 354), (0, 0, 0, 0)); w = 170 if row == "special" and i == 4 else 60
                    ImageDraw.Draw(im).ellipse((182 - w, 100, 182 + w, 300 + (6 if row == "running-right" and i % 2 else 0)), fill=(140, 140, 150, 255)); im.save(f / f"{row}-{i}.png")
            run = subprocess.run([sys.executable, str(SKILL / "scripts/model/sheet.py"), str(d / "c"), str(d / "frames"), str(d / "packs")], capture_output=True, text=True)
            self.assertEqual(run.returncode, 1, run.stdout + run.stderr)        # the check says which special frame is too big ...
            self.assertEqual([x for x in run.stdout.splitlines() if x.startswith("  -")], ["  - special 5 is 65% of the pet's size to fit its cell; make the move smaller"])
            sheet = Image.open(d / "packs/pebble/spritesheet.webp").getchannel("A")     # ... and the pet keeps its size
            box = sheet.crop((0, 0, 192, 208)).point(lambda v: 255 * (v > 8)).getbbox()
            self.assertAlmostEqual(box[3] - box[1], 168, delta=3)
            self.assertEqual(Image.open(d / "packs/pebble/special.webp").size, (1536, 208))
            studio.play(d / "packs", d / "play.html", [])
            page = (d / "play.html").read_text(encoding="utf-8")
            self.assertIn('"name": "Pebble"', page); self.assertNotIn("/*DATA*/null", page)
            Image.new("RGBA", (420, 408), (0, 0, 0, 0)).save(f / "review-5.png")      # one frame made again at another --px
            run = subprocess.run([sys.executable, str(SKILL / "scripts/model/sheet.py"), str(d / "c"), str(d / "frames"), str(d / "packs")], capture_output=True, text=True)
            self.assertEqual(run.returncode, 1); self.assertIn("pebble: frames of different sizes", run.stderr)


class Size(unittest.TestCase):
    def test_a_white_character_is_reported_as_hard_to_see_on_a_light_desktop(self):
        with tempfile.TemporaryDirectory() as d:
            img = Image.new("RGB", (400, 400), (0, 255, 0))
            ImageDraw.Draw(img).ellipse((100, 80, 300, 380), fill=(250, 250, 250))
            img.save(f"{d}/in.png")
            marks = studio.size_sheet(Path(f"{d}/in.png"), Path(f"{d}/out.png"))
            self.assertLess(marks["light"], 0.3)
            self.assertGreater(marks["dark"], 0.9)
            self.assertTrue(Path(f"{d}/out.png").exists())


if __name__ == "__main__":
    unittest.main()
