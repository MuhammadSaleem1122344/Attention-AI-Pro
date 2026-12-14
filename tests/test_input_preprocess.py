"""Tests for input_handler and preprocessor modules."""

import numpy as np
import pytest
from PIL import Image

from config import PreprocessConfig
from modules.input_handler import (
    load_image_from_bytes,
    load_image_from_pil,
    validate_frame,
)
from modules.preprocessor import apply_clahe_lighting, preprocess_frame


def test_validate_frame_handles_grayscale_and_bgra():
    gray = np.full((64, 80), 120, dtype=np.uint8)
    bgr_from_gray = validate_frame(gray)
    assert bgr_from_gray.shape == (64, 80, 3)

    bgra = np.full((64, 80, 4), 200, dtype=np.uint8)
    bgr_from_bgra = validate_frame(bgra)
    assert bgr_from_bgra.shape == (64, 80, 3)


def test_validate_frame_rejects_none():
    with pytest.raises(ValueError):
        validate_frame(None)


def test_load_image_from_pil_and_bytes():
    pil_img = Image.new("RGB", (120, 90), color=(10, 20, 30))
    bgr = load_image_from_pil(pil_img)
    assert bgr.shape == (90, 120, 3)
    # RGB (10, 20, 30) -> BGR (30, 20, 10)
    assert tuple(bgr[0, 0]) == (30, 20, 10)

    from io import BytesIO

    buf = BytesIO()
    pil_img.save(buf, format="PNG")
    decoded = load_image_from_bytes(buf.getvalue())
    assert decoded.shape == (90, 120, 3)


def test_preprocess_resizes_and_normalizes():
    big_frame = np.random.randint(0, 255, size=(1200, 1600, 3), dtype=np.uint8)
    cfg = PreprocessConfig(max_width=800, max_height=600, enable_clahe=True)
    result = preprocess_frame(big_frame, cfg=cfg)

    assert result.original_size == (1600, 1200)
    assert result.processed_size == (800, 600)
    assert result.scale_factor == pytest.approx(0.5)
    assert result.rgb.shape == (600, 800, 3)
    assert result.gray.shape == (600, 800)


def test_apply_clahe_preserves_shape_and_dtype():
    dark = np.full((100, 100, 3), 25, dtype=np.uint8)
    enhanced = apply_clahe_lighting(dark)
    assert enhanced.shape == dark.shape
    assert enhanced.dtype == np.uint8
