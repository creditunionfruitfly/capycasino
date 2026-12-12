"""Fit the original marquee and attract screen for each cabinet into one floor atlas."""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
MACHINES = ROOT / 'public/assets/art/machines'
TILE = 256
GUTTER = 2


def icon(sheet, column):
    x, y = (column % 4) * 128, (column // 4) * 128
    return sheet.crop((x + 1, y + 1, x + 127, y + 127))


def insert(canvas, image, rect):
    x, y, width, height = rect
    canvas.paste(image.resize((width, height), Image.Resampling.LANCZOS), (x, y))


def slot_screen(sheet, strips):
    screen = Image.new('RGB', (252, 186))
    insert(screen, sheet.crop((0, 384, 512, 512)), (0, 0, 252, 186))
    # The middle row is virtual stop zero, just as it is on first seat entry.
    for col, strip in enumerate(strips):
        left = 7 + round(col * 238 / len(strips))
        right = 7 + round((col + 1) * 238 / len(strips))
        for row, offset in enumerate((-1, 0, 1)):
            insert(screen, icon(sheet, 4 + strip[offset]), (left, 9 + row * 56, right - left - 2, 55))
    if len(strips) == 3:
        ImageDraw.Draw(screen).line((4, 94, 248, 94), fill='#d2a65c')
    return screen


def poker_screen(sheet, backs):
    screen = Image.new('RGB', (252, 186))
    insert(screen, sheet.crop((0, 384, 512, 512)), (0, 0, 252, 186))
    for i in range(5):
        insert(screen, icon(sheet, 4 + i), (30 + i * 39, 12, 34, 36))
    for i in range(5):
        x = 10 + i * 47
        ImageDraw.Draw(screen).rounded_rectangle((x, 60, x + 42, 134), radius=3, fill='#f5e7cc')
        insert(screen, backs, (x + 3, 63, 37, 69))
    return screen


def build():
    panels = json.loads((ROOT / 'art/machines/panels.json').read_text())
    rules = json.loads((ROOT / 'data/machine-rules.json').read_text())['titles']
    atlas = Image.new('RGB', (1024, 1024), '#201a26')
    backs = icon(Image.open(MACHINES / 'court-faces.webp').convert('RGB'), 14)
    titles = [p['id'] for p in panels if p['id'] != 'court-faces']
    for i, title in enumerate(titles):
        sheet = Image.open(MACHINES / f'{title}.webp').convert('RGB')
        x, y = i % 4 * TILE + GUTTER, i // 4 * TILE + GUTTER
        insert(atlas, sheet.crop((0, 0, 512, 128)), (x, y, 252, 60))
        screen = slot_screen(sheet, rules[title]['strips']) if title in rules else poker_screen(sheet, backs)
        atlas.paste(screen, (x, y + 66))
    atlas.save(MACHINES / 'idle-cabinets.webp', quality=86, method=6)


if __name__ == '__main__':
    build()
