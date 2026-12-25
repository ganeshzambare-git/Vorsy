"""Server-side Pillow image watermarking for public/processed project previews."""

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from PIL import Image

_DEFAULT_VORKSY_WATERMARK = (
    Path(__file__).resolve().parents[1] / "assets" / "brand" / "vorksy-full-watermark.png"
)
_DEFAULT_VINAY_SPONSOR = (
    Path(__file__).resolve().parents[1] / "assets" / "sponsors" / "vinay-electrical.png"
)
_FRONTEND_VINAY_SPONSOR = (
    Path(__file__).resolve().parents[3]
    / "frontend"
    / "public"
    / "assets"
    / "sponsors"
    / "vinay-electrical.png"
)


@dataclass(frozen=True)
class WatermarkResult:
    """Processed image output and provenance flags."""

    data: bytes
    watermark_applied: bool
    sponsor_co_branded: bool
    sponsor_asset_missing: bool


def _scale_overlay(
    overlay: Image.Image, *, target_width: int, opacity: float
) -> Image.Image:
    """Proportionally resize RGBA overlay and adjust alpha opacity without distortion."""
    rgba = overlay.convert("RGBA")
    orig_w, orig_h = rgba.size
    if orig_w <= 0 or orig_h <= 0:
        return rgba
    scaled_w = max(24, target_width)
    scaled_h = max(12, round((orig_h / orig_w) * scaled_w))
    resized = rgba.resize((scaled_w, scaled_h), Image.Resampling.LANCZOS)
    if opacity < 1.0:
        r, g, b, a = resized.split()
        a = a.point(lambda px: round(px * opacity))
        resized = Image.merge("RGBA", (r, g, b, a))
    return resized


def apply_project_watermarks(
    clean_bytes: bytes,
    *,
    mime_type: str,
    category_slug: str | None,
    vorksy_watermark_path: Path | None = None,
    sponsor_watermark_path: Path | None = None,
) -> WatermarkResult:
    """Composite bottom-right VORKSY wordmark (20% width, 45% opacity) and optional
    bottom-left Electrical sponsor badge when the official sponsor PNG exists.
    """
    wm_path = vorksy_watermark_path or _DEFAULT_VORKSY_WATERMARK
    if not wm_path.exists():
        return WatermarkResult(
            data=clean_bytes,
            watermark_applied=False,
            sponsor_co_branded=False,
            sponsor_asset_missing=(category_slug == "electrical"),
        )

    base_rgba = Image.open(BytesIO(clean_bytes)).convert("RGBA")
    base_w, base_h = base_rgba.size
    margin_x = max(12, round(base_w * 0.025))
    margin_y = max(12, round(base_h * 0.025))

    # VORKSY full wordmark: bottom-right, 20% width (spec: 18-22%), 45% opacity (spec: 35-55%)
    with Image.open(wm_path) as wm_img:
        overlay = _scale_overlay(
            wm_img, target_width=round(base_w * 0.20), opacity=0.45
        )
        pos_x = max(0, base_w - overlay.width - margin_x)
        pos_y = max(0, base_h - overlay.height - margin_y)
        base_rgba.alpha_composite(overlay, dest=(pos_x, pos_y))

    sponsor_co_branded = False
    sponsor_asset_missing = False
    if category_slug == "electrical":
        resolved_sponsor = sponsor_watermark_path
        if resolved_sponsor is None:
            if _DEFAULT_VINAY_SPONSOR.exists():
                resolved_sponsor = _DEFAULT_VINAY_SPONSOR
            elif _FRONTEND_VINAY_SPONSOR.exists():
                resolved_sponsor = _FRONTEND_VINAY_SPONSOR

        if resolved_sponsor is not None and resolved_sponsor.exists():
            with Image.open(resolved_sponsor) as sp_img:
                sp_overlay = _scale_overlay(
                    sp_img, target_width=round(base_w * 0.18), opacity=0.90
                )
                sp_y = max(0, base_h - sp_overlay.height - margin_y)
                base_rgba.alpha_composite(sp_overlay, dest=(margin_x, sp_y))
                sponsor_co_branded = True
        else:
            sponsor_asset_missing = True

    out = BytesIO()
    if mime_type == "image/jpeg":
        base_rgba.convert("RGB").save(out, format="JPEG", quality=92, optimize=True)
    elif mime_type == "image/webp":
        base_rgba.convert("RGB").save(out, format="WEBP", quality=90)
    else:
        base_rgba.save(out, format="PNG", optimize=True)

    return WatermarkResult(
        data=out.getvalue(),
        watermark_applied=True,
        sponsor_co_branded=sponsor_co_branded,
        sponsor_asset_missing=sponsor_asset_missing,
    )
