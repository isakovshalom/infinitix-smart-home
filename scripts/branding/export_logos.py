#!/usr/bin/env python3
"""Regenerate the derived INFINITIX logo exports from the supplied source artwork.

Inputs (as supplied by INFINITIX, never edited):
  branding/infinitix/logos/source/infinitix_pro_mark.pdf  (vector, Adobe Illustrator)
  branding/infinitix/logos/source/infinitix_wordmark.pdf  (raster 2375x2375 + alpha, Canva)

Outputs (branding/infinitix/logos/export/):
  infinitix_pro_mark_on_light.svg / .png   cyan X + dark "PRO", transparent background
  infinitix_pro_mark_on_dark.svg  / .png   cyan X + white "PRO", transparent background
  infinitix_x_symbol.svg          / .png   the X symbol alone (base for app/notification icons)
  infinitix_wordmark_on_light.png          original wordmark, transparent, trimmed
  infinitix_wordmark_on_dark.png           same with the dark lettering turned white

Requires: poppler-utils (pdftocairo, pdfimages), librsvg (rsvg-convert), Pillow.
Usage: python3 scripts/branding/export_logos.py [repo_root]
"""
from __future__ import annotations

import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

# The Illustrator page holds the mark twice: on white (top half) and on black (bottom half).
TOP_HALF_MAX_Y = 245.0
PADDING = 4.0
PNG_SIZE = 1024
CYAN_FILL = "rgb(34.00116%, 78.660583%, 93.455505%)"


def _run(*args: str) -> None:
    subprocess.run(args, check=True)


def _elements(body: str) -> list[str]:
    """Split the SVG body into top-level drawable elements (paths and glyph groups)."""
    pattern = re.compile(r"<path[^>]*/>|<g fill=[^>]*>.*?</g>|<g clip-path=.*?</g>", re.S)
    return pattern.findall(body)


def _first_y(element: str) -> float:
    match = re.search(r'\by="([\d.]+)"', element) or re.search(r'd="M [\d.]+ ([\d.]+)', element)
    return float(match.group(1)) if match else -1.0


def _bbox_from_png(png: Path, scale: float) -> tuple[float, float, float, float]:
    box = Image.open(png).getchannel("A").getbbox()
    if box is None:
        raise ValueError(f"{png} is empty")
    return tuple(v / scale for v in box)  # type: ignore[return-value]


def _write_svg(defs: str, header: str, elements: list[str], out: Path, tmp: Path) -> None:
    full = f'{header}{defs}{"".join(elements)}</svg>\n'
    probe = tmp / "probe.svg"
    probe.write_text(full)
    scale = 8.0
    probe_png = tmp / "probe.png"
    _run("rsvg-convert", "-z", str(scale), "-o", str(probe_png), str(probe))
    x0, y0, x1, y1 = _bbox_from_png(probe_png, scale)
    x0, y0, x1, y1 = x0 - PADDING, y0 - PADDING, x1 + PADDING, y1 + PADDING
    side = max(x1 - x0, y1 - y0)  # square canvas, content centred
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    view_box = f"{cx - side / 2:.3f} {cy - side / 2:.3f} {side:.3f} {side:.3f}"
    cropped = re.sub(r'width="[^"]*" height="[^"]*" viewBox="[^"]*"',
                     f'width="{side:.3f}" height="{side:.3f}" viewBox="{view_box}"', full, count=1)
    out.write_text(cropped)
    _run("rsvg-convert", "-w", str(PNG_SIZE), "-h", str(PNG_SIZE), "-o", str(out.with_suffix(".png")), str(out))


def export_pro_mark(source: Path, out_dir: Path, tmp: Path) -> None:
    svg_path = tmp / "pro.svg"
    _run("pdftocairo", "-svg", str(source), str(svg_path))
    svg = svg_path.read_text()
    header = svg[: svg.index("<defs>")]
    defs = svg[svg.index("<defs>"): svg.index("</defs>") + len("</defs>")]
    elements = _elements(svg[svg.index("</defs>"):])
    top = [
        e for e in elements
        if "clip-path" not in e and 0 < _first_y(e) < TOP_HALF_MAX_Y and "Z M 457.449219" not in e
    ]
    symbol = [e for e in top if CYAN_FILL in e and e.startswith("<path")]
    on_dark = [e.replace('fill="rgb(6.307983%, 5.787659%, 5.090332%)"', 'fill="rgb(100%, 100%, 100%)"') for e in top]
    _write_svg(defs, header, top, out_dir / "infinitix_pro_mark_on_light.svg", tmp)
    _write_svg(defs, header, on_dark, out_dir / "infinitix_pro_mark_on_dark.svg", tmp)
    _write_svg(defs, header, symbol, out_dir / "infinitix_x_symbol.svg", tmp)


# The Canva image is a framed two-panel card: wordmark on white (top), on black (bottom).
PANEL_INSET = 0.04  # fraction of the image size skipped at each panel edge (frame)
SOLID_DISTANCE = 200.0  # colour distance from the background treated as fully opaque


def _knock_out(panel: Image.Image, background: int) -> Image.Image:
    """Turn a flat white (255) or black (0) background into transparency, un-blending edges."""
    out = Image.new("RGBA", panel.size)
    src, dst = panel.load(), out.load()
    for y in range(panel.height):
        for x in range(panel.width):
            rgb = src[x, y]
            distance = max(abs(c - background) for c in rgb)
            alpha = min(1.0, distance / SOLID_DISTANCE)
            if alpha < 0.02:
                dst[x, y] = (0, 0, 0, 0)
                continue
            colour = tuple(
                max(0, min(255, round((c - (1 - alpha) * background) / alpha))) for c in rgb
            )
            dst[x, y] = (*colour, round(alpha * 255))
    return out.crop(out.getchannel("A").getbbox())


def export_wordmark(source: Path, out_dir: Path, tmp: Path) -> None:
    _run("pdfimages", "-png", str(source), str(tmp / "wm"))
    card = Image.open(tmp / "wm-000.png").convert("RGB")
    w, h = card.size
    inset = round(min(w, h) * PANEL_INSET)
    top = card.crop((inset, inset, w - inset, h // 2 - inset))
    bottom = card.crop((inset, h // 2 + inset, w - inset, h - inset))
    _knock_out(top, 255).save(out_dir / "infinitix_wordmark_on_light.png")
    _knock_out(bottom, 0).save(out_dir / "infinitix_wordmark_on_dark.png")


def main() -> int:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]
    logos = root / "branding" / "infinitix" / "logos"
    out_dir = logos / "export"
    out_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp_name:
        tmp = Path(tmp_name)
        export_pro_mark(logos / "source" / "infinitix_pro_mark.pdf", out_dir, tmp)
        export_wordmark(logos / "source" / "infinitix_wordmark.pdf", out_dir, tmp)
    for f in sorted(out_dir.iterdir()):
        print(f.relative_to(root))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
