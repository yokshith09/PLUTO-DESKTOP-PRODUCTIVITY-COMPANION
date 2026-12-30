"""python3 -m unittest discover -s .claude/skills/pluto-character-studio/scripts"""
import copy
import json
import re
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
