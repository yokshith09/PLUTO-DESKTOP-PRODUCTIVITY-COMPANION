"""Small website pictures of the approved characters that are not in the download yet.

Run from the repository root: python3 scripts/site-coming.py [frames folder] (needs Pillow)
Shows the models people will really get: the standing pictures of collection 2 are renders of them. Collection 1 was
approved from concept pictures, so its models are rendered first, and that folder given here:
  animate.py desktop-pet-docs/design/collection-1 <frames folder> --rows idle --frames 0 --px 208 --samples 32
Each becomes website/coming/<id>.webp: 440x440 (shown at 220), standing on the bottom edge, transparent.
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "website" / "coming"
OUT.mkdir(exist_ok=True)
pictures = {f.stem: f for f in (ROOT / "desktop-pet-docs/design/collection-2/base").glob("*.webp")}
if len(sys.argv) > 1:
    pictures |= {f.parent.name: f for f in Path(sys.argv[1]).glob("*/idle-0.png")}
for name, src in sorted(pictures.items()):
    img = Image.open(src).convert("RGBA")
    img = img.crop(img.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    k = 432 / max(img.size)
    img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    tile = Image.new("RGBA", (440, 440))
    tile.alpha_composite(img, ((440 - img.width) // 2, 436 - img.height))
    tile.save(OUT / f"{name}.webp", quality=82, method=6)
