"""Draws the app icons in public/icons: the coral player ghost on the menu purple.

Run once with `python scripts/make-icons.py` (needs Pillow); the PNGs are committed.
"""
from pathlib import Path

from PIL import Image, ImageDraw

BG = (43, 33, 64, 255)        # #2b2140, the menu panels
CORAL = (255, 122, 89, 255)   # #ff7a59, the player
OUTLINE = (255, 255, 255, 255)
EYES = (27, 21, 48, 255)      # #1b1530
OUT = Path(__file__).resolve().parent.parent / 'public' / 'icons'
SCALE = 4  # draw big, then shrink: smooth edges


def ghost(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float) -> None:
    """A sheet ghost: round dome, straight sides, a wavy hem of three bumps, two eyes."""
    top, bottom = cy - r, cy + r * 1.05
    left, right = cx - r, cx + r
    outline = r * 0.12
    for grow, colour in ((outline, OUTLINE), (0, CORAL)):
        draw.ellipse([left - grow, top - grow, right + grow, top + 2 * r + grow], fill=colour)
        draw.rectangle([left - grow, cy, right + grow, bottom - r * 0.2], fill=colour)
        bump = (right - left + 2 * grow) / 3
        for i in range(3):
            x0 = left - grow + i * bump
            draw.ellipse([x0, bottom - r * 0.45 - grow, x0 + bump, bottom + grow * 0.6], fill=colour)
    eye_w, eye_h = r * 0.2, r * 0.32
    for dx in (-0.36, 0.36):
        ex, ey = cx + dx * r, cy - r * 0.05
        draw.ellipse([ex - eye_w / 2, ey - eye_h / 2, ex + eye_w / 2, ey + eye_h / 2], fill=EYES)


def icon(size: int, maskable: bool) -> Image.Image:
    big = size * SCALE
    image = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    if maskable:
        # Full bleed; the ghost stays inside the 80 % safe circle.
        draw.rectangle([0, 0, big, big], fill=BG)
        r = big * 0.24
    else:
        draw.rounded_rectangle([0, 0, big - 1, big - 1], radius=big * 0.22, fill=BG)
        r = big * 0.3
    ghost(draw, big / 2, big / 2 - r * 0.08, r)
    return image.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    icon(192, False).save(OUT / 'icon-192.png')
    icon(512, False).save(OUT / 'icon-512.png')
    icon(512, True).save(OUT / 'icon-maskable-512.png')
    print('wrote', sorted(p.name for p in OUT.iterdir()))
