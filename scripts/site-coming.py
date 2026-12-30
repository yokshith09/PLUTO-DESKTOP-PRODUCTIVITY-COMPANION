"""Small website pictures of the approved characters that are not in the app yet.

Run from the repository root: python3 scripts/site-coming.py (needs Pillow)
Each standing picture in desktop-pet-docs/design/collection-*/base becomes website/coming/<id>.webp:
440x440 (shown at 220), standing on the bottom edge, transparent.
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "website" / "coming"
OUT.mkdir(exist_ok=True)
for src in sorted((ROOT / "desktop-pet-docs/design").glob("collection-*/base/*.webp")):
    img = Image.open(src).convert("RGBA")
    img = img.crop(img.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    img.thumbnail((432, 432), Image.LANCZOS)
    tile = Image.new("RGBA", (440, 440))
    tile.alpha_composite(img, ((440 - img.width) // 2, 436 - img.height))
    tile.save(OUT / src.name, quality=82, method=6)
