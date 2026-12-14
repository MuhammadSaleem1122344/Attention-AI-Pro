"""Head pose estimation (solvePnP), eye gaze tracking, EAR, and MAR metrics."""

from dataclasses import dataclass
from typing import Dict, Optional, Tuple

import cv2
import numpy as np

from config import THRESHOLD_CFG, ThresholdConfig
from modules.face_analyzer import FaceDetectionResult

# Landmark indices for MediaPipe 478-point face mesh
LEFT_EYE_EAR_IDX = (33, 160, 158, 133, 153, 144)
RIGHT_EYE_EAR_IDX = (362, 385, 387, 263, 373, 380)

# Iris centers in MediaPipe 478-point topology (fallback to eye center if <478)
LEFT_IRIS_CENTER_IDX = 468
RIGHT_IRIS_CENTER_IDX = 473
LEFT_EYE_LIDS_IDX = (159, 145)
RIGHT_EYE_LIDS_IDX = (386, 374)

# Mouth landmarks for MAR
MOUTH_CORNERS_IDX = (61, 291)
MOUTH_VERTICAL_PAIRS = ((81, 178), (13, 14), (311, 402))

# 6-point canonical 3D face model (OpenCV camera coordinates: +X right, +Y down, +Z away)
POSE_LANDMARK_IDS = (1, 152, 33, 263, 61, 291)
MODEL_POINTS_3D = np.array(
    [
        (0.0, 0.0, 0.0),        # Nose tip (1)
        (0.0, 65.0, 12.0),      # Chin (152)
        (-43.0, -32.0, 26.0),   # Left eye outer corner in image (33)
        (43.0, -32.0, 26.0),    # Right eye outer corner in image (263)
        (-29.0, 28.0, 24.0),    # Left mouth corner in image (61)
        (29.0, 28.0, 24.0),     # Right mouth corner in image (291)
    ],
    dtype=np.float64,
)


@dataclass
class GazePoseResult:
    """Head orientation, eye gaze, and eye/mouth openness metrics."""

    yaw: float
    pitch: float
    roll: float
    gaze_x: float  # -1 (left) to +1 (right)
    gaze_y: float  # -1 (up) to +1 (down)
    gaze_direction: str
    left_ear: float
    right_ear: float
    avg_ear: float
    mar: float
    is_blinking: bool
    is_yawning: bool
    nose_point_2d: Tuple[int, int]
    gaze_target_2d: Tuple[int, int]
    pose_axis_points_2d: Optional[np.ndarray] = None  # Projected 3D axes for visualization


def _euclidean(p1: np.ndarray, p2: np.ndarray) -> float:
    return float(np.linalg.norm(p1[:2] - p2[:2]))


def compute_ear(landmarks_px: np.ndarray, indices: Tuple[int, int, int, int, int, int]) -> float:
    """Compute Eye Aspect Ratio (EAR) from 6 eye landmarks."""
    p1, p2, p3, p4, p5, p6 = (landmarks_px[i] for i in indices)
    vertical_1 = _euclidean(p2, p6)
    vertical_2 = _euclidean(p3, p5)
    horizontal = max(1e-6, _euclidean(p1, p4))
    return (vertical_1 + vertical_2) / (2.0 * horizontal)


def compute_mar(landmarks_px: np.ndarray) -> float:
    """Compute Mouth Aspect Ratio (MAR) from outer corners and vertical lip pairs."""
    left_c = landmarks_px[MOUTH_CORNERS_IDX[0]]
    right_c = landmarks_px[MOUTH_CORNERS_IDX[1]]
    horizontal = max(1e-6, _euclidean(left_c, right_c))
    vertical_sum = sum(
        _euclidean(landmarks_px[top_idx], landmarks_px[bot_idx])
        for top_idx, bot_idx in MOUTH_VERTICAL_PAIRS
    )
    return vertical_sum / (len(MOUTH_VERTICAL_PAIRS) * horizontal)


def estimate_head_pose(
    landmarks_px: np.ndarray, image_shape: Tuple[int, int]
) -> Tuple[float, float, float, np.ndarray]:
    """Estimate head Yaw, Pitch, Roll (degrees) and projected 3D pose axes via solvePnP."""
    img_h, img_w = image_shape[:2]
    image_points = np.array(
        [landmarks_px[idx, :2] for idx in POSE_LANDMARK_IDS], dtype=np.float64
    )

    focal_length = float(max(img_w, img_h))
    center = (img_w / 2.0, img_h / 2.0)
    camera_matrix = np.array(
        [
            [focal_length, 0.0, center[0]],
            [0.0, focal_length, center[1]],
            [0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )
    dist_coeffs = np.zeros((4, 1), dtype=np.float64)

    success, rvec, tvec = cv2.solvePnP(
        MODEL_POINTS_3D,
        image_points,
        camera_matrix,
        dist_coeffs,
        flags=cv2.SOLVEPNP_ITERATIVE,
    )

    if not success:
        return 0.0, 0.0, 0.0, np.zeros((4, 2), dtype=np.int32)

    rmat, _ = cv2.Rodrigues(rvec)
    angles, _, _, _, _, _ = cv2.RQDecomp3x3(rmat)

    # RQDecomp3x3 returns angles around X (pitch), Y (yaw), Z (roll) in degrees
    pitch = float(angles[0])
    yaw = float(angles[1])
    roll = float(angles[2])

    # Normalize angles to [-180, 180]
    pitch = ((pitch + 180.0) % 360.0) - 180.0
    yaw = ((yaw + 180.0) % 360.0) - 180.0
    roll = ((roll + 180.0) % 360.0) - 180.0

    # Project 3D orientation axes from the nose tip for visualization
    axis_3d = np.array(
        [
            (0.0, 0.0, 0.0),      # Origin (nose tip)
            (45.0, 0.0, 0.0),     # X axis
            (0.0, -45.0, 0.0),    # Y axis (up)
            (0.0, 0.0, -65.0),    # Z axis (forward toward camera)
        ],
        dtype=np.float64,
    )
    projected, _ = cv2.projectPoints(axis_3d, rvec, tvec, camera_matrix, dist_coeffs)
    axis_2d = np.round(projected.reshape(-1, 2)).astype(np.int32)
    return yaw, pitch, roll, axis_2d


def estimate_eye_gaze(
    landmarks_px: np.ndarray,
    blendshapes: Optional[Dict[str, float]] = None,
    cfg: ThresholdConfig = THRESHOLD_CFG,
) -> Tuple[float, float, str]:
    """Estimate normalized iris gaze offset (gaze_x, gaze_y) and discrete direction."""
    has_iris = landmarks_px.shape[0] > RIGHT_IRIS_CENTER_IDX

    def _single_eye_offset(
        outer_idx: int, inner_idx: int, top_idx: int, bot_idx: int, iris_idx: int
    ) -> Tuple[float, float]:
        outer_pt = landmarks_px[outer_idx, :2]
        inner_pt = landmarks_px[inner_idx, :2]
        top_pt = landmarks_px[top_idx, :2]
        bot_pt = landmarks_px[bot_idx, :2]

        eye_center = (outer_pt + inner_pt) / 2.0
        eye_width = max(1e-5, float(np.linalg.norm(inner_pt - outer_pt)))
        half_w = eye_width / 2.0
        # Stabilize vertical denominator when eyelids narrow
        half_h = max(eye_width * 0.18, abs(float(bot_pt[1] - top_pt[1])) / 2.0)

        if has_iris:
            iris_pt = landmarks_px[iris_idx, :2]
        else:
            iris_pt = (top_pt + bot_pt) / 2.0

        dx = float((iris_pt[0] - eye_center[0]) / half_w)
        dy = float((iris_pt[1] - (top_pt[1] + bot_pt[1]) / 2.0) / half_h)
        return dx, dy

    lx, ly = _single_eye_offset(
        33, 133, LEFT_EYE_LIDS_IDX[0], LEFT_EYE_LIDS_IDX[1], LEFT_IRIS_CENTER_IDX
    )
    rx, ry = _single_eye_offset(
        362, 263, RIGHT_EYE_LIDS_IDX[0], RIGHT_EYE_LIDS_IDX[1], RIGHT_IRIS_CENTER_IDX
    )
    gaze_x = float(np.clip((lx + rx) / 2.0, -1.0, 1.0))
    gaze_y = float(np.clip((ly + ry) / 2.0, -1.0, 1.0))

    # Refine with MediaPipe eyeLook blendshapes when available
    if blendshapes:
        bs_right = 0.5 * (
            blendshapes.get("eyeLookOutLeft", 0.0) + blendshapes.get("eyeLookInRight", 0.0)
        )
        bs_left = 0.5 * (
            blendshapes.get("eyeLookInLeft", 0.0) + blendshapes.get("eyeLookOutRight", 0.0)
        )
        bs_up = 0.5 * (
            blendshapes.get("eyeLookUpLeft", 0.0) + blendshapes.get("eyeLookUpRight", 0.0)
        )
        bs_down = 0.5 * (
            blendshapes.get("eyeLookDownLeft", 0.0) + blendshapes.get("eyeLookDownRight", 0.0)
        )
        bs_gx = float(bs_right - bs_left)
        bs_gy = float(bs_down - bs_up)
        gaze_x = float(np.clip(0.65 * gaze_x + 0.35 * bs_gx, -1.0, 1.0))
        gaze_y = float(np.clip(0.65 * gaze_y + 0.35 * bs_gy, -1.0, 1.0))

    tol = cfg.gaze_center_tolerance
    if abs(gaze_x) <= tol and abs(gaze_y) <= tol * 1.35:
        direction = "Center"
    elif abs(gaze_x) >= abs(gaze_y):
        direction = "Right" if gaze_x > 0 else "Left"
    else:
        direction = "Down" if gaze_y > 0 else "Up"

    return gaze_x, gaze_y, direction


def estimate_gaze_and_pose(
    face: FaceDetectionResult,
    image_shape: Tuple[int, int],
    cfg: ThresholdConfig = THRESHOLD_CFG,
) -> GazePoseResult:
    """Compute all geometric head pose, eye gaze, EAR, and MAR metrics for a detected face."""
    lm = face.landmarks_px
    left_ear = compute_ear(lm, LEFT_EYE_EAR_IDX)
    right_ear = compute_ear(lm, RIGHT_EYE_EAR_IDX)
    avg_ear = 0.5 * (left_ear + right_ear)
    mar = compute_mar(lm)

    yaw, pitch, roll, axis_2d = estimate_head_pose(lm, image_shape)
    gaze_x, gaze_y, gaze_direction = estimate_eye_gaze(lm, face.blendshapes, cfg=cfg)

    nose_pt = (int(round(lm[1, 0])), int(round(lm[1, 1])))
    # Project a clean 2D gaze target vector from midpoint between eyes
    eye_mid_x = 0.5 * (lm[33, 0] + lm[263, 0])
    eye_mid_y = 0.5 * (lm[33, 1] + lm[263, 1])
    vector_scale = max(45.0, (face.bbox[2] - face.bbox[0]) * 0.45)
    gaze_target = (
        int(round(eye_mid_x + gaze_x * vector_scale + np.sin(np.radians(yaw)) * vector_scale * 0.4)),
        int(round(eye_mid_y + gaze_y * vector_scale - np.sin(np.radians(pitch)) * vector_scale * 0.4)),
    )

    return GazePoseResult(
        yaw=yaw,
        pitch=pitch,
        roll=roll,
        gaze_x=gaze_x,
        gaze_y=gaze_y,
        gaze_direction=gaze_direction,
        left_ear=left_ear,
        right_ear=right_ear,
        avg_ear=avg_ear,
        mar=mar,
        is_blinking=avg_ear < cfg.ear_closed,
        is_yawning=mar > cfg.mar_yawn,
        nose_point_2d=nose_pt,
        gaze_target_2d=gaze_target,
        pose_axis_points_2d=axis_2d,
    )
