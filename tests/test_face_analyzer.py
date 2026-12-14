"""Tests for FaceAnalyzer module."""

import numpy as np
import pytest

from config import FACE_LANDMARKER_MODEL_PATH
from modules.face_analyzer import FaceAnalyzer


def test_face_analyzer_initializes_and_handles_blank_frame():
    assert FACE_LANDMARKER_MODEL_PATH.exists()
    blank_rgb = np.zeros((240, 320, 3), dtype=np.uint8)
    with FaceAnalyzer() as analyzer:
        faces = analyzer.analyze(blank_rgb)
        assert faces == []
        assert analyzer.analyze_primary(blank_rgb) is None


def test_face_analyzer_rejects_invalid_shape():
    invalid_gray = np.zeros((100, 100), dtype=np.uint8)
    with FaceAnalyzer() as analyzer:
        with pytest.raises(ValueError):
            analyzer.analyze(invalid_gray)
