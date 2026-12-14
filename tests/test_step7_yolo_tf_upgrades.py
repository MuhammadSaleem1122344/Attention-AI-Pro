"""Tests for new YOLOv8 distraction logic, TensorFlow Grad-CAM metrics, and upgraded Engine."""

import numpy as np
import pytest

from modules.attention_engine import AttentionEngine
from modules.expression_saliency import analyze_expression_and_saliency
from modules.gaze_pose_estimator import estimate_gaze_and_pose
from modules.tf_attention_net import compute_gradcam_metrics
from modules.visualizer import RenderOptions, render_attention_overlay
from modules.yolo_detector import YoloObject, evaluate_yolo_detections
from tests.test_step4_signals import _make_synthetic_face


def test_yolo_phone_near_face_triggers_penalty():
    face_bbox = (200, 120, 400, 340)
    objs = [
        YoloObject(label="person", confidence=0.92, bbox=(150, 80, 480, 460), category="person"),
        YoloObject(label="cell phone", confidence=0.81, bbox=(320, 240, 410, 370), category="distractor"),
    ]
    scene = evaluate_yolo_detections(objs, primary_face_bbox=face_bbox)
    assert scene.phone_detected is True
    assert scene.phone_near_face is True
    assert scene.distraction_penalty >= 30.0
    assert any("Cell phone" in n for n in scene.notes)


def test_yolo_multi_person_and_clean_desk():
    objs = [
        YoloObject(label="person", confidence=0.95, bbox=(100, 50, 300, 400), category="person"),
        YoloObject(label="person", confidence=0.88, bbox=(350, 60, 520, 410), category="person"),
        YoloObject(label="laptop", confidence=0.85, bbox=(120, 300, 450, 470), category="context"),
    ]
    scene = evaluate_yolo_detections(objs, primary_face_bbox=(150, 80, 250, 200))
    assert scene.phone_detected is False
    assert scene.multi_person_present is True
    assert scene.people_count == 2
    assert scene.distraction_penalty == pytest.approx(8.0)


def test_tf_gradcam_metrics_shape_and_range():
    cam_crop = np.zeros((10, 10), dtype=np.float32)
    cam_crop[:5, :] = 1.0  # Strong upper-face (eyes/brows) focus
    res = compute_gradcam_metrics(
        cam_crop=cam_crop,
        full_shape=(480, 640),
        face_bbox=(200, 100, 400, 340),
        feature_energy=1.6,
    )
    assert res.gradcam_norm.shape == (480, 640)
    assert res.gradcam_color.shape == (480, 640, 3)
    assert 0.0 <= res.deep_engagement_score <= 100.0
    assert 0.0 <= res.face_clarity_score <= 100.0
    assert res.upper_face_focus_ratio >= 0.45


def test_upgraded_attention_engine_integrates_yolo_tf_and_fatigue():
    face = _make_synthetic_face(eye_open_offset=8.0)
    gp = estimate_gaze_and_pose(face, (480, 640))
    rgb = np.full((480, 640, 3), 120, dtype=np.uint8)
    sal = analyze_expression_and_saliency(rgb, face, gp)

    cam_crop = np.ones((10, 10), dtype=np.float32) * 0.8
    tf_res = compute_gradcam_metrics(cam_crop, (480, 640), face.bbox, feature_energy=1.8)

    yolo_phone = evaluate_yolo_detections(
        [YoloObject("cell phone", 0.85, (280, 220, 380, 340), "distractor")],
        primary_face_bbox=face.bbox,
    )

    engine = AttentionEngine()
    res = engine.evaluate(
        face,
        gp,
        sal,
        mode="photo",
        yolo_scene=yolo_phone,
        tf_attention=tf_res,
        frame_shape=(480, 640),
    )
    assert res.focus_persona == "Phone Distracted"
    assert res.attention_score <= 42.0
    assert res.posture_distance == "Optimal"
    assert "TF Deep Clarity" in res.component_scores
    assert "Workspace Focus" in res.component_scores

    rendered = render_attention_overlay(
        rgb[:, :, ::-1],
        res,
        options=RenderOptions(show_heatmap=True, heatmap_mode="hybrid", show_yolo_boxes=True),
    )
    assert rendered.shape == (480, 640, 3)
