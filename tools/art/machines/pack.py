"""Pack authored cabinet panels for a GPU or canvas using one texture per title."""
import argparse
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "art/machines/sources"
TARGET = ROOT / "public/assets/art/machines"
SIZE = 512
TILE = 128


def pack(spec):
    name = spec["id"]
    with Image.open(SOURCE / f"{name}.png") as image:
        original = image.convert("RGB")
    atlas = Image.new("RGB", (SIZE, SIZE))

    def panel(rect, destination, size):
        # A one-pixel inset avoids sampling an adjacent divider when downscaling.
        x0, y0, x1, y1 = rect
        crop = original.crop((x0 + 1, y0 + 1, x1 - 1, y1 - 1))
        atlas.paste(crop.resize(size, Image.Resampling.LANCZOS), destination)

    if name == "court-faces":
        for row in range(4):
            for col in range(4):
                panel((round(col * original.width / 4), round(row * original.height / 4),
                       round((col + 1) * original.width / 4), round((row + 1) * original.height / 4)),
                      (col * TILE, row * TILE), (TILE, TILE))
    else:
        rows = [0] + [round(original.height * y) for y in spec["rowCuts"]] + [original.height]
        panel((0, 0, original.width, rows[1]), (0, 0), (SIZE, TILE))
        panel((0, rows[3], original.width, rows[4]), (0, 3 * TILE), (SIZE, TILE))
        for index, source_index in enumerate(spec["tileOrder"]):
            col, row = source_index % 4, source_index // 4 + 1
            panel((round(original.width * col / 4), rows[row],
                   round(original.width * (col + 1) / 4), rows[row + 1]),
                  ((index % 4) * TILE, (1 + index // 4) * TILE), (TILE, TILE))
    atlas.save(TARGET / f"{name}.webp", quality=86, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("title", nargs="*", help="Optional profile IDs to rebuild")
    args = parser.parse_args()
    profiles = json.loads((ROOT / "art/machines/panels.json").read_text())
    TARGET.mkdir(parents=True, exist_ok=True)
    for profile in profiles:
        if not args.title or profile["id"] in args.title:
            pack(profile)
