"""Frame resizing, color space conversion, and lighting normalization."""

from dataclasses import dataclass
from typing import Optional, Tuple

import cv2
import numpy as np

from config import PREPROCESS_CFG, PreprocessConfig
from modules.input_handler import validate_frame


@dataclass
class PreprocessedFrame:
    """Container holding normalized image representations for downstream CV modules."""

    bgr: np.ndarray
    rgb: np.ndarray
    gray: np.ndarray
    scale_factor: float
    original_size: Tuple[int, int]  # (width, height)
    processed_size: Tuple[int, int]  # (width, height)


def resize_with_aspect_ratio(
    image: np.ndarray, max_width: int, max_height: int
) -> Tuple[np.ndarray, float]:
    """Downscale an image to fit within (max_width, max_height) while preserving aspect ratio."""
    h, w = image.shape[:2]
    if w <= max_width and h <= max_height:
        return image, 1.0

    scale = min(max_width / float(w), max_height / float(h))
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    resized = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_AREA)
    return resized, scale


def apply_clahe_lighting(
    bgr_image: np.ndarray,
    clip_limit: float = 2.0,
    tile_grid_size: Tuple[int, int] = (8, 8),
) -> np.ndarray:
    """Normalize uneven or low lighting on the luminance channel without distorting hue."""
    lab = cv2.cvtColor(bgr_image, cv2.COLOR_BGR2LAB)
    l_channel, a_channel, b_channel = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=tile_grid_size)
    l_enhanced = clahe.apply(l_channel)
    merged = cv2.merge((l_enhanced, a_channel, b_channel))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def preprocess_frame(
    frame: np.ndarray,
    cfg: PreprocessConfig = PREPROCESS_CFG,
    apply_lighting_norm: Optional[bool] = None,
) -> PreprocessedFrame:
    """Validate, resize, optionally normalize lighting, and convert a frame for analysis."""
    clean_bgr = validate_frame(frame)
    orig_h, orig_w = clean_bgr.shape[:2]

    resized_bgr, scale = resize_with_aspect_ratio(
        clean_bgr, cfg.max_width, cfg.max_height
    )
    proc_h, proc_w = resized_bgr.shape[:2]

    use_clahe = cfg.enable_clahe if apply_lighting_norm is None else apply_lighting_norm
    analysis_bgr = (
        apply_clahe_lighting(resized_bgr, cfg.clahe_clip_limit, cfg.clahe_tile_grid_size)
        if use_clahe
        else resized_bgr
    )

    rgb = cv2.cvtColor(analysis_bgr, cv2.COLOR_BGR2RGB)
    gray = cv2.cvtColor(analysis_bgr, cv2.COLOR_BGR2GRAY)

    return PreprocessedFrame(
        bgr=resized_bgr,
        rgb=rgb,
        gray=gray,
        scale_factor=scale,
        original_size=(orig_w, orig_h),
        processed_size=(proc_w, proc_h),
    )
