"""Tests for visualizer and reporter modules."""

import json

import numpy as np
import pytest

from modules.attention_engine import AttentionEngine
from modules.expression_saliency import analyze_expression_and_saliency
from modules.gaze_pose_estimator import estimate_gaze_and_pose
from modules.reporter import SessionReporter
from modules.visualizer import RenderOptions, render_attention_overlay
from tests.test_step4_signals import _make_synthetic_face


def test_visualizer_renders_overlays_and_preserves_input():
    bgr = np.full((480, 640, 3), 100, dtype=np.uint8)
    original_copy = bgr.copy()

    face = _make_synthetic_face(
        eye_open_offset=8.0,
        blendshapes={"mouthSmileLeft": 0.4, "mouthSmileRight": 0.4},
    )
    gp = estimate_gaze_and_pose(face, (480, 640))
    sal = analyze_expression_and_saliency(bgr[:, :, ::-1], face, gp)
    res = AttentionEngine().evaluate(face, gp, sal, mode="photo")

    opts = RenderOptions(
        show_bbox=True,
        show_landmarks=True,
        show_gaze_arrow=True,
        show_pose_axes=True,
        show_heatmap=True,
        show_hud=True,
    )
    rendered = render_attention_overlay(bgr, res, options=opts)

    assert rendered.shape == bgr.shape
    assert rendered.dtype == np.uint8
    assert np.array_equal(bgr, original_copy)  # input was not mutated
    assert not np.array_equal(rendered, original_copy)  # overlays were drawn


def test_visualizer_no_face_banner():
    bgr = np.zeros((300, 400, 3), dtype=np.uint8)
    res = AttentionEngine().evaluate(None, None, None, mode="photo")
    rendered = render_attention_overlay(bgr, res)
    assert rendered.shape == bgr.shape
    assert np.any(rendered > 0)  # HUD banner was drawn


def test_session_reporter_logs_summarizes_and_exports(tmp_path):
    bgr = np.full((480, 640, 3), 120, dtype=np.uint8)
    face = _make_synthetic_face(eye_open_offset=8.0)
    gp = estimate_gaze_and_pose(face, (480, 640))
    sal = analyze_expression_and_saliency(bgr[:, :, ::-1], face, gp)
    engine = AttentionEngine()

    res1 = engine.evaluate(face, gp, sal, mode="photo")
    res2 = engine.evaluate(None, None, None, mode="photo")

    reporter = SessionReporter()
    reporter.log_result(res1, source="photo_1.jpg")
    reporter.log_result(res2, source="photo_2.jpg")

    summary = reporter.get_summary()
    assert summary["total_frames"] == 2
    assert summary["faces_detected"] == 1
    assert summary["avg_attention_score"] == res1.attention_score

    df = reporter.to_dataframe()
    assert len(df) == 2

    json_file = reporter.export_json(tmp_path / "report.json")
    csv_file = reporter.export_csv(tmp_path / "report.csv")
    assert json_file.exists()
    assert csv_file.exists()

    parsed = json.loads(json_file.read_text(encoding="utf-8"))
    assert parsed["summary"]["total_frames"] == 2
    assert len(parsed["records"]) == 2
