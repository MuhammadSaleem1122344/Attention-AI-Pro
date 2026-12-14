"""Facial expression/engagement estimation and Face Attention Heatmap generator."""

from dataclasses import dataclass, field
from typing import Dict, Tuple

import cv2
import numpy as np

from modules.face_analyzer import FaceDetectionResult
from modules.gaze_pose_estimator import GazePoseResult

# Key landmark indices defining attention-bearing facial regions
LEFT_EYE_REGION_IDX = (33, 133, 159, 145)
RIGHT_EYE_REGION_IDX = (362, 263, 386, 374)
BROWS_REGION_IDX = (70, 63, 105, 66, 107, 336, 296, 334, 293, 300)
MOUTH_REGION_IDX = (61, 291, 13, 14, 0, 17)
NOSE_CENTER_IDX = (1, 6, 197, 195)
FACE_OVAL_IDX = (
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
    397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
    172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
)


@dataclass
class ExpressionSaliencyResult:
    """Facial expression probabilities, engagement score, and spatial attention heatmap."""

    dominant_expression: str
    engagement_score: float  # 0 to 100
    expression_scores: Dict[str, float]
    heatmap_norm: np.ndarray  # float32 (H, W) in [0, 1]
    heatmap_color: np.ndarray  # uint8 BGR (H, W, 3)
    region_attention_share: Dict[str, float] = field(default_factory=dict)


def analyze_expression_engagement(
    face: FaceDetectionResult, gaze_pose: GazePoseResult
) -> Tuple[str, float, Dict[str, float]]:
    """Derive interpretable expression & engagement scores from MediaPipe blendshapes + geometry."""
    bs = face.blendshapes

    smile = 0.5 * (bs.get("mouthSmileLeft", 0.0) + bs.get("mouthSmileRight", 0.0))
    frown = 0.5 * (bs.get("mouthFrownLeft", 0.0) + bs.get("mouthFrownRight", 0.0))
    brow_down = 0.5 * (bs.get("browDownLeft", 0.0) + bs.get("browDownRight", 0.0))
    brow_up = bs.get("browInnerUp", 0.0)
    eye_wide = 0.5 * (bs.get("eyeWideLeft", 0.0) + bs.get("eyeWideRight", 0.0))
    eye_blink = 0.5 * (bs.get("eyeBlinkLeft", 0.0) + bs.get("eyeBlinkRight", 0.0))
    eye_squint = 0.5 * (bs.get("eyeSquintLeft", 0.0) + bs.get("eyeSquintRight", 0.0))
    jaw_open = bs.get("jawOpen", 0.0)

    # Fatigue combines low EAR, blendshape blink score, and yawning
    fatigue_raw = max(
        eye_blink,
        0.75 if gaze_pose.is_blinking else 0.0,
        0.85 if gaze_pose.is_yawning else jaw_open * 0.55,
    )
    confused_raw = float(np.clip(0.55 * brow_down + 0.35 * brow_up + 0.25 * frown, 0.0, 1.0))
    surprised_raw = float(np.clip(0.55 * eye_wide + 0.35 * brow_up + 0.30 * jaw_open, 0.0, 1.0))
    engaged_positive_raw = float(np.clip(0.65 * smile + 0.25 * eye_squint + 0.20 * (1.0 - fatigue_raw), 0.0, 1.0))
    focused_neutral_raw = float(
        np.clip(
            1.0 - 0.80 * fatigue_raw - 0.45 * frown - 0.35 * max(0.0, jaw_open - 0.25),
            0.05,
            1.0,
        )
    )

    raw_scores = {
        "Focused / Neutral": focused_neutral_raw,
        "Engaged / Positive": engaged_positive_raw,
        "Alert / Surprised": surprised_raw,
        "Confused / Furrowed": confused_raw,
        "Tired / Drowsy": float(np.clip(fatigue_raw, 0.0, 1.0)),
    }

    total = sum(raw_scores.values()) or 1.0
    probs = {k: round((v / total) * 100.0, 1) for k, v in raw_scores.items()}

    # Choose dominant label prioritizing strong fatigue/smile/confusion cues when prominent
    if fatigue_raw >= 0.60:
        dominant = "Tired / Drowsy"
    elif confused_raw >= 0.48:
        dominant = "Confused / Furrowed"
    elif surprised_raw >= 0.52 and jaw_open < 0.65:
        dominant = "Alert / Surprised"
    elif smile >= 0.35:
        dominant = "Engaged / Positive"
    else:
        dominant = "Focused / Neutral"

    # Engagement score (0-100): high for focused/positive/alert, penalized for fatigue/strong frown
    engagement_score = (
        85.0
        + 15.0 * engaged_positive_raw
        + 5.0 * min(eye_wide, 0.5)
        - 55.0 * fatigue_raw
        - 18.0 * confused_raw
    )
    engagement_score = float(np.clip(engagement_score, 0.0, 100.0))

    return dominant, engagement_score, probs


def _add_gaussian_blob(
    canvas: np.ndarray, cx: float, cy: float, sigma_x: float, sigma_y: float, weight: float
) -> None:
    """Add an elliptical 2D Gaussian activation blob onto canvas in-place."""
    h, w = canvas.shape
    rx = max(2, int(np.ceil(3.0 * sigma_x)))
    ry = max(2, int(np.ceil(3.0 * sigma_y)))
    x0 = max(0, int(cx) - rx)
    x1 = min(w, int(cx) + rx + 1)
    y0 = max(0, int(cy) - ry)
    y1 = min(h, int(cy) + ry + 1)
    if x0 >= x1 or y0 >= y1:
        return

    xs = np.arange(x0, x1, dtype=np.float32) - np.float32(cx)
    ys = np.arange(y0, y1, dtype=np.float32) - np.float32(cy)
    gx, gy = np.meshgrid(xs, ys)
    blob = np.exp(-0.5 * ((gx / max(1.0, sigma_x)) ** 2 + (gy / max(1.0, sigma_y)) ** 2))
    canvas[y0:y1, x0:x1] += np.float32(weight) * blob


def generate_attention_heatmap(
    rgb_image: np.ndarray,
    face: FaceDetectionResult,
    gaze_pose: GazePoseResult,
) -> Tuple[np.ndarray, np.ndarray, Dict[str, float]]:
    """Generate a face-masked visual attention heatmap showing active attention regions."""
    h, w = rgb_image.shape[:2]
    lm = face.landmarks_px
    x1, y1, x2, y2 = face.bbox
    face_w = max(20.0, float(x2 - x1))
    face_h = max(20.0, float(y2 - y1))

    heatmap = np.zeros((h, w), dtype=np.float32)

    # Dynamic weights for each facial attention region
    eye_active = 1.0 if not gaze_pose.is_blinking else 0.45
    gaze_centering = max(0.4, 1.0 - 0.5 * np.hypot(gaze_pose.gaze_x, gaze_pose.gaze_y))
    eyes_weight = float(np.clip(0.95 * eye_active * (0.65 + 0.35 * gaze_centering), 0.30, 1.25))

    bs = face.blendshapes
    brow_activity = 0.5 * (bs.get("browDownLeft", 0.0) + bs.get("browDownRight", 0.0)) + bs.get("browInnerUp", 0.0)
    brows_weight = float(np.clip(0.42 + 0.55 * brow_activity, 0.35, 1.0))

    mouth_activity = 0.5 * (bs.get("mouthSmileLeft", 0.0) + bs.get("mouthSmileRight", 0.0)) + bs.get("jawOpen", 0.0)
    mouth_weight = float(np.clip(0.32 + 0.60 * mouth_activity + (0.35 if gaze_pose.is_yawning else 0.0), 0.25, 1.0))
    nose_weight = float(np.clip(0.55 - 0.008 * (abs(gaze_pose.yaw) + abs(gaze_pose.pitch)), 0.20, 0.65))

    # Eye centers (prefer iris centers if available)
    left_eye_pt = lm[468, :2] if lm.shape[0] > 468 else np.mean(lm[list(LEFT_EYE_REGION_IDX), :2], axis=0)
    right_eye_pt = lm[473, :2] if lm.shape[0] > 473 else np.mean(lm[list(RIGHT_EYE_REGION_IDX), :2], axis=0)
    brows_center = np.mean(lm[list(BROWS_REGION_IDX), :2], axis=0)
    mouth_center = np.mean(lm[list(MOUTH_REGION_IDX), :2], axis=0)
    nose_center = np.mean(lm[list(NOSE_CENTER_IDX), :2], axis=0)

    _add_gaussian_blob(heatmap, left_eye_pt[0], left_eye_pt[1], face_w * 0.11, face_h * 0.075, eyes_weight)
    _add_gaussian_blob(heatmap, right_eye_pt[0], right_eye_pt[1], face_w * 0.11, face_h * 0.075, eyes_weight)
    _add_gaussian_blob(heatmap, brows_center[0], brows_center[1], face_w * 0.22, face_h * 0.065, brows_weight * 0.75)
    _add_gaussian_blob(heatmap, nose_center[0], nose_center[1], face_w * 0.10, face_h * 0.11, nose_weight)
    _add_gaussian_blob(heatmap, mouth_center[0], mouth_center[1], face_w * 0.18, face_h * 0.085, mouth_weight)

    # Blend subtle local gradient saliency inside the face oval
    gray = cv2.cvtColor(rgb_image, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    grad_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    grad_mag = cv2.GaussianBlur(np.hypot(grad_x, grad_y), (0, 0), sigmaX=max(3.0, face_w * 0.06))
    if np.max(grad_mag) > 1e-6:
        grad_mag = grad_mag / np.max(grad_mag)

    # Soft mask restricted to face oval
    face_mask = np.zeros((h, w), dtype=np.float32)
    oval_pts = np.round(lm[list(FACE_OVAL_IDX), :2]).astype(np.int32)
    cv2.fillConvexPoly(face_mask, cv2.convexHull(oval_pts), 1.0)
    face_mask = cv2.GaussianBlur(face_mask, (0, 0), sigmaX=max(3.0, face_w * 0.05))

    combined = (0.82 * heatmap + 0.25 * grad_mag) * face_mask
    max_val = float(np.max(combined))
    if max_val > 1e-6:
        combined = np.clip(combined / max_val, 0.0, 1.0)

    heatmap_u8 = np.uint8(np.round(combined * 255.0))
    heatmap_color = cv2.applyColorMap(heatmap_u8, cv2.COLORMAP_JET)

    region_sum = eyes_weight + brows_weight + mouth_weight + nose_weight
    region_share = {
        "Eyes & Gaze": round((eyes_weight / region_sum) * 100.0, 1),
        "Brows": round((brows_weight / region_sum) * 100.0, 1),
        "Mouth": round((mouth_weight / region_sum) * 100.0, 1),
        "Head Center": round((nose_weight / region_sum) * 100.0, 1),
    }

    return combined.astype(np.float32), heatmap_color, region_share


def analyze_expression_and_saliency(
    rgb_image: np.ndarray,
    face: FaceDetectionResult,
    gaze_pose: GazePoseResult,
) -> ExpressionSaliencyResult:
    """Run both expression/engagement classification and attention heatmap generation."""
    dominant, engagement_score, expr_probs = analyze_expression_engagement(face, gaze_pose)
    heatmap_norm, heatmap_color, region_share = generate_attention_heatmap(
        rgb_image, face, gaze_pose
    )
    return ExpressionSaliencyResult(
        dominant_expression=dominant,
        engagement_score=engagement_score,
        expression_scores=expr_probs,
        heatmap_norm=heatmap_norm,
        heatmap_color=heatmap_color,
        region_attention_share=region_share,
    )
