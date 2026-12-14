"""Tests for gaze_pose_estimator and expression_saliency modules."""

import numpy as np
import pytest

from modules.expression_saliency import (
    analyze_expression_and_saliency,
    analyze_expression_engagement,
)
from modules.face_analyzer import FaceDetectionResult
from modules.gaze_pose_estimator import (
    compute_ear,
    compute_mar,
    estimate_gaze_and_pose,
    LEFT_EYE_EAR_IDX,
    RIGHT_EYE_EAR_IDX,
)


def _make_synthetic_face(
    img_w: int = 640,
    img_h: int = 480,
    eye_open_offset: float = 8.0,
    mouth_open_offset: float = 4.0,
    iris_shift_x: float = 0.0,
    nose_shift_x: float = 0.0,
    blendshapes: dict | None = None,
) -> FaceDetectionResult:
    """Create a synthetic 478-point FaceDetectionResult centered in the frame."""
    lm = np.zeros((478, 3), dtype=np.float32)
    cx, cy = img_w / 2.0, img_h / 2.0

    # Face oval points roughly around center
    oval_pts = [
        (0, -110), (35, -105), (65, -90), (85, -60), (92, -20), (92, 20),
        (85, 60), (65, 90), (35, 110), (0, 115), (-35, 110), (-65, 90),
        (-85, 60), (-92, 20), (-92, -20), (-85, -60), (-65, -90), (-35, -105),
    ]
    oval_ids = (
        10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
        397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
        172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
    )
    for idx_pos, lm_id in enumerate(oval_ids):
        ox, oy = oval_pts[idx_pos % len(oval_pts)]
        lm[lm_id] = [cx + ox, cy + oy, 0.0]

    # Canonical pose landmarks
    lm[1] = [cx + nose_shift_x, cy, 0.0]       # Nose tip
    lm[152] = [cx, cy + 95.0, 0.0]             # Chin
    lm[6] = [cx, cy - 20.0, 0.0]
    lm[197] = [cx, cy - 10.0, 0.0]
    lm[195] = [cx, cy - 5.0, 0.0]

    # Left eye (viewer's left)
    lm[33] = [cx - 65.0, cy - 35.0, 0.0]
    lm[133] = [cx - 25.0, cy - 35.0, 0.0]
    lm[160] = [cx - 52.0, cy - 35.0 - eye_open_offset, 0.0]
    lm[158] = [cx - 38.0, cy - 35.0 - eye_open_offset, 0.0]
    lm[153] = [cx - 38.0, cy - 35.0 + eye_open_offset, 0.0]
    lm[144] = [cx - 52.0, cy - 35.0 + eye_open_offset, 0.0]
    lm[159] = [cx - 45.0, cy - 35.0 - eye_open_offset, 0.0]
    lm[145] = [cx - 45.0, cy - 35.0 + eye_open_offset, 0.0]
    lm[468] = [cx - 45.0 + iris_shift_x, cy - 35.0, 0.0]

    # Right eye (viewer's right)
    lm[362] = [cx + 25.0, cy - 35.0, 0.0]
    lm[263] = [cx + 65.0, cy - 35.0, 0.0]
    lm[385] = [cx + 38.0, cy - 35.0 - eye_open_offset, 0.0]
    lm[387] = [cx + 52.0, cy - 35.0 - eye_open_offset, 0.0]
    lm[373] = [cx + 52.0, cy - 35.0 + eye_open_offset, 0.0]
    lm[380] = [cx + 38.0, cy - 35.0 + eye_open_offset, 0.0]
    lm[386] = [cx + 45.0, cy - 35.0 - eye_open_offset, 0.0]
    lm[374] = [cx + 45.0, cy - 35.0 + eye_open_offset, 0.0]
    lm[473] = [cx + 45.0 + iris_shift_x, cy - 35.0, 0.0]

    # Brows
    for b_idx in (70, 63, 105, 66, 107, 336, 296, 334, 293, 300):
        lm[b_idx] = [cx, cy - 60.0, 0.0]

    # Mouth
    lm[61] = [cx - 35.0, cy + 40.0, 0.0]
    lm[291] = [cx + 35.0, cy + 40.0, 0.0]
    lm[81] = [cx - 15.0, cy + 40.0 - mouth_open_offset, 0.0]
    lm[178] = [cx - 15.0, cy + 40.0 + mouth_open_offset, 0.0]
    lm[13] = [cx, cy + 40.0 - mouth_open_offset, 0.0]
    lm[14] = [cx, cy + 40.0 + mouth_open_offset, 0.0]
    lm[311] = [cx + 15.0, cy + 40.0 - mouth_open_offset, 0.0]
    lm[402] = [cx + 15.0, cy + 40.0 + mouth_open_offset, 0.0]
    lm[0] = [cx, cy + 34.0, 0.0]
    lm[17] = [cx, cy + 48.0, 0.0]

    norm = lm.copy()
    norm[:, 0] /= img_w
    norm[:, 1] /= img_h

    return FaceDetectionResult(
        face_index=0,
        bbox=(int(cx - 100), int(cy - 120), int(cx + 100), int(cy + 120)),
        landmarks_norm=norm,
        landmarks_px=lm,
        blendshapes=blendshapes or {},
    )


def test_ear_mar_and_centered_gaze_pose():
    face = _make_synthetic_face(eye_open_offset=8.0, mouth_open_offset=3.0)
    res = estimate_gaze_and_pose(face, (480, 640))

    assert res.avg_ear == pytest.approx(0.40, abs=0.02)
    assert res.mar == pytest.approx(6.0 / 70.0, abs=0.02)
    assert not res.is_blinking
    assert not res.is_yawning
    assert res.gaze_direction == "Center"
    assert abs(res.yaw) < 12.0
    assert abs(res.pitch) < 12.0
    assert abs(res.roll) < 10.0


def test_blinking_yawning_and_gaze_right():
    face = _make_synthetic_face(
        eye_open_offset=2.0,  # EAR = 0.10 -> blinking
        mouth_open_offset=26.0,  # MAR = 52/70 -> yawning
        iris_shift_x=10.0,  # shifted right
    )
    res = estimate_gaze_and_pose(face, (480, 640))
    assert res.is_blinking
    assert res.is_yawning
    assert res.gaze_direction == "Right"


def test_expression_and_heatmap_generation():
    face = _make_synthetic_face(
        blendshapes={"mouthSmileLeft": 0.7, "mouthSmileRight": 0.7, "eyeSquintLeft": 0.3, "eyeSquintRight": 0.3}
    )
    gaze_pose = estimate_gaze_and_pose(face, (480, 640))
    rgb = np.full((480, 640, 3), 128, dtype=np.uint8)

    saliency = analyze_expression_and_saliency(rgb, face, gaze_pose)
    assert saliency.dominant_expression == "Engaged / Positive"
    assert saliency.engagement_score > 75.0
    assert saliency.heatmap_norm.shape == (480, 640)
    assert saliency.heatmap_norm.min() >= 0.0
    assert saliency.heatmap_norm.max() <= 1.0
    assert saliency.heatmap_color.shape == (480, 640, 3)
    assert sum(saliency.region_attention_share.values()) == pytest.approx(100.0, abs=0.5)


def test_drowsy_expression_penalizes_engagement():
    face = _make_synthetic_face(
        eye_open_offset=1.5,
        blendshapes={"eyeBlinkLeft": 0.85, "eyeBlinkRight": 0.85},
    )
    gaze_pose = estimate_gaze_and_pose(face, (480, 640))
    dom, score, _ = analyze_expression_engagement(face, gaze_pose)
    assert dom == "Tired / Drowsy"
    assert score < 55.0
