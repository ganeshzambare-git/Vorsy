"""Server-side Pillow image watermarking for public/processed project & product previews."""

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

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


def _compute_anchor(
    base_w: int,
    base_h: int,
    ov_w: int,
    ov_h: int,
    *,
    position: str,
    margin_x: int,
    margin_y: int,
) -> tuple[int, int]:
    if position == "top-left":
        return margin_x, margin_y
    if position == "top-right":
        return max(0, base_w - ov_w - margin_x), margin_y
    if position == "bottom-left":
        return margin_x, max(0, base_h - ov_h - margin_y)
    if position == "center":
        return max(0, (base_w - ov_w) // 2), max(0, (base_h - ov_h) // 2)
    return max(0, base_w - ov_w - margin_x), max(0, base_h - ov_h - margin_y)


def _hex_to_rgba(hex_color: str, opacity: float) -> tuple[int, int, int, int]:
    cleaned = hex_color.lstrip("#")
    if len(cleaned) != 6:
        return (255, 255, 255, round(255 * opacity))
    r = int(cleaned[0:2], 16)
    g = int(cleaned[2:4], 16)
    b = int(cleaned[4:6], 16)
    return (r, g, b, max(10, min(255, round(255 * opacity))))


def _render_text_overlay(
    text_str: str,
    *,
    font_size: int,
    text_color: str,
    opacity: float,
    rotation: float,
) -> Image.Image:
    try:
        font = ImageFont.load_default(size=max(12, font_size))
    except TypeError:
        font = ImageFont.load_default()
    dummy = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
    draw = ImageDraw.Draw(dummy)
    bbox = draw.textbbox((0, 0), text_str, font=font)
    tw = int(max(24, (bbox[2] - bbox[0]) + 16))
    th = int(max(16, (bbox[3] - bbox[1]) + 12))
    layer = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    ldraw = ImageDraw.Draw(layer)
    ldraw.text((8, 6), text_str, font=font, fill=_hex_to_rgba(text_color, opacity))
    if abs(rotation) > 0.1:
        layer = layer.rotate(rotation, expand=True, resample=Image.Resampling.BICUBIC)
    return layer


def generate_sample_preview_image() -> bytes:
    """Create a clean neutral sample canvas in memory when no uploaded image is chosen."""
    img = Image.new("RGB", (960, 540), (243, 247, 247))
    draw = ImageDraw.Draw(img)
    draw.rectangle([(0, 0), (960, 110)], fill=(8, 30, 54))
    draw.rectangle([(48, 150), (912, 492)], fill=(255, 255, 255), outline=(203, 213, 225), width=2)
    draw.text((64, 42), "VORKSY Watermark Preview Sample", fill=(255, 255, 255))
    draw.text((76, 185), "Sample Product / Service Asset (960x540)", fill=(16, 42, 67))
    out = BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def apply_configured_watermark(
    clean_bytes: bytes,
    *,
    mime_type: str,
    watermark_type: str = "combined",
    position: str = "bottom-right",
    opacity: float = 0.45,
    width_ratio: float = 0.20,
    margin_x: int = 16,
    margin_y: int = 16,
    rotation: float = 0.0,
    is_enabled: bool = True,
    service_slug: str | None = None,
    layers: dict[str, Any] | None = None,
) -> WatermarkResult:
    """Composite server-side Pillow watermark layers from admin WatermarkConfig."""
    if not is_enabled:
        return WatermarkResult(
            data=clean_bytes,
            watermark_applied=False,
            sponsor_co_branded=False,
            sponsor_asset_missing=False,
        )

    cfg_layers = layers or {}
    base_rgba = Image.open(BytesIO(clean_bytes)).convert("RGBA")
    base_w, base_h = base_rgba.size
    applied = False
    sponsor_co_branded = False
    sponsor_asset_missing = False

    # 1. Logo layer (VORKSY official brand watermark)
    if watermark_type in {"logo", "combined"}:
        asset_name = str(cfg_layers.get("logo_asset") or "vorksy-full-watermark.png")
        candidate = Path(__file__).resolve().parents[1] / "assets" / "brand" / asset_name
        if not candidate.exists():
            candidate = _DEFAULT_VORKSY_WATERMARK
        if candidate.exists():
            with Image.open(candidate) as wm_img:
                target_w = max(48, round(base_w * max(0.05, min(0.60, width_ratio))))
                overlay = _scale_overlay(wm_img, target_width=target_w, opacity=opacity)
                if abs(rotation) > 0.1:
                    overlay = overlay.rotate(
                        rotation, expand=True, resample=Image.Resampling.BICUBIC
                    )
                if cfg_layers.get("repeat_pattern"):
                    step_x = max(overlay.width + 48, round(base_w / 3))
                    step_y = max(overlay.height + 48, round(base_h / 3))
                    for x in range(margin_x, base_w - 20, step_x):
                        for y in range(margin_y, base_h - 20, step_y):
                            base_rgba.alpha_composite(overlay, dest=(x, y))
                else:
                    px, py = _compute_anchor(
                        base_w,
                        base_h,
                        overlay.width,
                        overlay.height,
                        position=position,
                        margin_x=margin_x,
                        margin_y=margin_y,
                    )
                    base_rgba.alpha_composite(overlay, dest=(px, py))
                applied = True

    # 2. Text layer
    if watermark_type in {"text", "combined"}:
        wm_text = str(cfg_layers.get("text") or "VORKSY").strip()
        if wm_text:
            text_overlay = _render_text_overlay(
                wm_text,
                font_size=int(cfg_layers.get("font_size") or 28),
                text_color=str(cfg_layers.get("text_color") or "#FFFFFF"),
                opacity=opacity,
                rotation=rotation,
            )
            tx_pos = (
                "top-right"
                if watermark_type == "combined" and position == "bottom-right"
                else position
            )
            px, py = _compute_anchor(
                base_w,
                base_h,
                text_overlay.width,
                text_overlay.height,
                position=tx_pos,
                margin_x=margin_x,
                margin_y=margin_y,
            )
            base_rgba.alpha_composite(text_overlay, dest=(px, py))
            applied = True

    # 3. Sponsor layer — strictly enforced for Electrical Services ONLY
    sponsor_requested = watermark_type == "sponsor" or bool(cfg_layers.get("sponsor_enabled"))
    if sponsor_requested and service_slug == "electrical":
        sp_path = (
            _DEFAULT_VINAY_SPONSOR
            if _DEFAULT_VINAY_SPONSOR.exists()
            else (_FRONTEND_VINAY_SPONSOR if _FRONTEND_VINAY_SPONSOR.exists() else None)
        )
        if sp_path is not None:
            with Image.open(sp_path) as sp_img:
                sp_opacity = float(cfg_layers.get("sponsor_opacity") or 0.90)
                sp_pos = str(cfg_layers.get("sponsor_position") or "bottom-left")
                sp_overlay = _scale_overlay(
                    sp_img, target_width=round(base_w * 0.18), opacity=sp_opacity
                )
                sx, sy = _compute_anchor(
                    base_w,
                    base_h,
                    sp_overlay.width,
                    sp_overlay.height,
                    position=sp_pos,
                    margin_x=margin_x,
                    margin_y=margin_y,
                )
                base_rgba.alpha_composite(sp_overlay, dest=(sx, sy))
                sponsor_co_branded = True
                applied = True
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
        watermark_applied=applied,
        sponsor_co_branded=sponsor_co_branded,
        sponsor_asset_missing=sponsor_asset_missing,
    )
