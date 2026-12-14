"""Tests for AttentionEngine fusion, classification, and temporal tracking."""

import numpy as np

from config import THRESHOLD_CFG
from modules.attention_engine import AttentionEngine
from modules.expression_saliency import analyze_expression_and_saliency
from modules.gaze_pose_estimator import estimate_gaze_and_pose
from tests.test_step4_signals import _make_synthetic_face


def test_attention_engine_high_attention_photo():
    face = _make_synthetic_face(
        eye_open_offset=8.0,
        mouth_open_offset=3.0,
        blendshapes={"mouthSmileLeft": 0.45, "mouthSmileRight": 0.45},
    )
    gaze_pose = estimate_gaze_and_pose(face, (480, 640))
    rgb = np.full((480, 640, 3), 120, dtype=np.uint8)
    saliency = analyze_expression_and_saliency(rgb, face, gaze_pose)

    engine = AttentionEngine()
    res = engine.evaluate(face, gaze_pose, saliency, mode="photo")

    assert res.face_detected is True
    assert res.attention_score >= 75.0
    assert res.state_label == "Highly Attentive"
    assert len(res.reasons) >= 3


def test_attention_engine_distracted_gaze_drops_score():
    face = _make_synthetic_face(eye_open_offset=8.0, iris_shift_x=14.0)
    gaze_pose = estimate_gaze_and_pose(face, (480, 640))
    rgb = np.full((480, 640, 3), 120, dtype=np.uint8)
    saliency = analyze_expression_and_saliency(rgb, face, gaze_pose)

    engine = AttentionEngine()
    res = engine.evaluate(face, gaze_pose, saliency, mode="photo")

    assert res.component_scores["Eye Gaze"] < 55.0
    assert res.attention_score < 80.0
    assert any("Eye gaze shifted" in r for r in res.reasons)


def test_attention_engine_no_face():
    engine = AttentionEngine()
    res = engine.evaluate(None, None, None, mode="photo")
    assert res.face_detected is False
    assert res.attention_score == 0.0
    assert res.state_label == "No Face Detected"


def test_attention_engine_video_blink_and_drowsy_tracking():
    engine = AttentionEngine()
    rgb = np.full((480, 640, 3), 120, dtype=np.uint8)

    closed_face = _make_synthetic_face(
        eye_open_offset=1.5,
        blendshapes={"eyeBlinkLeft": 0.9, "eyeBlinkRight": 0.9},
    )
    closed_gp = estimate_gaze_and_pose(closed_face, (480, 640))
    closed_sal = analyze_expression_and_saliency(rgb, closed_face, closed_gp)

    open_face = _make_synthetic_face(eye_open_offset=8.0)
    open_gp = estimate_gaze_and_pose(open_face, (480, 640))
    open_sal = analyze_expression_and_saliency(rgb, open_face, open_gp)

    # Simulate a short blink (3 closed frames then open)
    for _ in range(3):
        engine.evaluate(closed_face, closed_gp, closed_sal, mode="video")
    res_after_blink = engine.evaluate(open_face, open_gp, open_sal, mode="video")
    assert res_after_blink.blink_count == 1
    assert res_after_blink.drowsy_alert is False

    # Simulate prolonged drowsiness
    for _ in range(THRESHOLD_CFG.drowsy_consec_frames):
        res_drowsy = engine.evaluate(closed_face, closed_gp, closed_sal, mode="video")
    assert res_drowsy.drowsy_alert is True
    assert res_drowsy.state_label == "Inattentive / Drowsy"
