from __future__ import annotations

import base64
import io
import re

import matplotlib
from matplotlib import rc_context
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure

matplotlib.use("Agg")


SVG_SIZE_PATTERN = re.compile(r'width="([0-9.]+)pt"\s+height="([0-9.]+)pt"')

STYLE_PRESETS = {
    "paper_serif": {
        "mathtext.fontset": "stix",
        "mathtext.default": "it",
        "font.family": "serif",
        "font.serif": ["Times New Roman", "STIXGeneral", "DejaVu Serif"],
        "svg.fonttype": "path",
        "font_size": 24.0,
        "padding_px": 12,
    },
    "sans": {
        "mathtext.fontset": "dejavusans",
        "mathtext.default": "regular",
        "font.family": "sans-serif",
        "font.sans-serif": ["Arial", "Helvetica", "DejaVu Sans"],
        "svg.fonttype": "path",
        "font_size": 24.0,
        "padding_px": 12,
    },
    "compact": {
        "mathtext.fontset": "stix",
        "mathtext.default": "it",
        "font.family": "serif",
        "font.serif": ["Times New Roman", "STIXGeneral", "DejaVu Serif"],
        "svg.fonttype": "path",
        "font_size": 20.0,
        "padding_px": 6,
    },
}


def render_formula_svg(
    latex: str,
    style: str = "paper_serif",
    font_size: float = 24.0,
    padding_px: int = 12,
) -> dict[str, str | float | None]:
    expression = normalize_formula_source(latex)
    normalized_style = normalize_style(style)
    preset = STYLE_PRESETS[normalized_style]
    effective_font_size = font_size if font_size > 0 else float(preset["font_size"])
    effective_padding = padding_px if padding_px >= 0 else int(preset["padding_px"])
    with rc_context(
        {
            key: value
            for key, value in preset.items()
            if key not in {"font_size", "padding_px"}
        }
    ):
        figure = Figure(figsize=(2, 1), dpi=200)
        canvas = FigureCanvasAgg(figure)
        text = figure.text(0, 0, f"${expression}$", fontsize=effective_font_size, fontfamily=preset["font.family"])

        canvas.draw()
        renderer = canvas.get_renderer()
        bbox = text.get_window_extent(renderer=renderer)

        width_px = bbox.width + (effective_padding * 2)
        height_px = bbox.height + (effective_padding * 2)
        figure.set_size_inches(width_px / figure.dpi, height_px / figure.dpi)
        text.set_position((effective_padding / width_px, effective_padding / height_px))

        canvas = FigureCanvasAgg(figure)
        canvas.draw()

        buffer = io.BytesIO()
        figure.savefig(buffer, format="svg", transparent=True, bbox_inches="tight", pad_inches=0.02)
        svg = buffer.getvalue().decode("utf-8")
    width_pt, height_pt = extract_svg_size(svg)

    return {
        "latex": expression,
        "style": normalized_style,
        "svg": svg,
        "preview_data_url": "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii"),
        "width_pt": width_pt,
        "height_pt": height_pt,
    }


def normalize_formula_source(latex: str) -> str:
    value = latex.strip()
    if not value:
        raise ValueError("LaTeX formula is empty.")
    if value.startswith("$") and value.endswith("$") and len(value) >= 2:
        value = value[1:-1].strip()
    return value


def normalize_style(style: str) -> str:
    value = (style or "").strip().lower()
    if value in STYLE_PRESETS:
        return value
    return "paper_serif"


def extract_svg_size(svg: str) -> tuple[float | None, float | None]:
    match = SVG_SIZE_PATTERN.search(svg)
    if not match:
        return None, None
    return float(match.group(1)), float(match.group(2))
