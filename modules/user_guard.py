"""User-only photo validation guard, image quality telemetry, and smart coaching tips."""

from dataclasses import dataclass, field
from typing import List, Optional, Tuple

import cv2
import numpy as np

from modules.attention_engine import AttentionResult
from modules.face_analyzer import FaceDetectionResult
from modules.yolo_detector import YoloSceneResult


@dataclass
class ImageQualityMetrics:
    """Sharpness and exposure quality metrics for the user's face region."""

    sharpness_score: float  # 0 to 100
    brightness_score: float  # 0 to 100
    mean_luminance: float
    laplacian_variance: float
    quality_label: str  # "Good", "Dim", "Overexposed", "Blurry"


@dataclass
class UserPhotoValidation:
    """Validation decision ensuring only valid user face photos are accepted."""

    allowed: bool
    reason: str
    face_count: int
    face_area_ratio: float
    quality: ImageQualityMetrics


def compute_face_quality(
    rgb_image: np.ndarray, face_bbox: Optional[Tuple[int, int, int, int]] = None
) -> ImageQualityMetrics:
    """Measure sharpness (Laplacian variance) and brightness on the face ROI."""
    h, w = rgb_image.shape[:2]
    if face_bbox is not None:
        x1, y1, x2, y2 = face_bbox
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, max(x1 + 4, x2)), min(h, max(y1 + 4, y2))
        roi = rgb_image[y1:y2, x1:x2]
    else:
        roi = rgb_image

    gray = cv2.cvtColor(roi, cv2.COLOR_RGB2GRAY)
    mean_lum = float(np.mean(gray))
    lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    # Sharpness score saturating smoothly around Laplacian variance ~250
    sharpness = float(np.clip((lap_var / 220.0) * 100.0, 0.0, 100.0))
    # Ideal facial luminance sits roughly around 95 - 165
    dist_from_ideal = max(0.0, abs(mean_lum - 130.0) - 35.0)
    brightness = float(np.clip(100.0 - dist_from_ideal * 1.15, 0.0, 100.0))

    if mean_lum < 55.0:
        label = "Dim"
    elif mean_lum > 215.0:
        label = "Overexposed"
    elif lap_var < 35.0:
        label = "Blurry"
    else:
        label = "Good"

    return ImageQualityMetrics(
        sharpness_score=round(sharpness, 1),
        brightness_score=round(brightness, 1),
        mean_luminance=round(mean_lum, 1),
        laplacian_variance=round(lap_var, 1),
        quality_label=label,
    )


def validate_user_photo(
    rgb_image: np.ndarray,
    faces: List[FaceDetectionResult],
    min_face_area_ratio: float = 0.012,
    min_face_dim_px: int = 28,
) -> UserPhotoValidation:
    """Strictly validate that an uploaded image contains a clear human/user face."""
    h, w = rgb_image.shape[:2]
    total_area = float(max(1, h * w))

    if not faces:
        quality = compute_face_quality(rgb_image, None)
        return UserPhotoValidation(
            allowed=False,
            reason=(
                "Only user face pictures are allowed. No human face was detected in this image."
            ),
            face_count=0,
            face_area_ratio=0.0,
            quality=quality,
        )

    primary = faces[0]
    x1, y1, x2, y2 = primary.bbox
    face_w = max(0, x2 - x1)
    face_h = max(0, y2 - y1)
    area_ratio = float(primary.bbox_area) / total_area
    quality = compute_face_quality(rgb_image, primary.bbox)

    if face_w < min_face_dim_px or face_h < min_face_dim_px or area_ratio < min_face_area_ratio:
        return UserPhotoValidation(
            allowed=False,
            reason=(
                "User face is too small or unclear. Please upload a clear photo showing the user's face."
            ),
            face_count=len(faces),
            face_area_ratio=round(area_ratio, 4),
            quality=quality,
        )

    return UserPhotoValidation(
        allowed=True,
        reason="Valid user face verified.",
        face_count=len(faces),
        face_area_ratio=round(area_ratio, 4),
        quality=quality,
    )


def generate_coaching_tips(
    result: AttentionResult,
    quality: Optional[ImageQualityMetrics] = None,
    yolo_scene: Optional[YoloSceneResult] = None,
) -> List[str]:
    """Generate actionable coaching advice based on attention, posture, fatigue, and quality."""
    if not result.face_detected:
        return ["Center your face in front of the camera with clear front lighting."]

    tips: List[str] = []
    if yolo_scene is not None and yolo_scene.phone_detected:
        tips.append("Put away your cell phone to immediately boost your focus score.")
    if result.drowsy_alert or result.fatigue_index >= 65.0:
        tips.append("High visual fatigue detected — blink fully or take a short 2-minute eye break.")
    if result.posture_distance == "Too Close":
        tips.append("Move slightly back from the camera for ergonomic posture and wider framing.")
    elif result.posture_distance == "Too Far":
        tips.append("Move closer to the camera so eye gaze and micro-expressions track accurately.")

    if result.gaze_pose is not None:
        if abs(result.gaze_pose.yaw) > 18.0 or abs(result.gaze_pose.pitch) > 15.0:
            tips.append("Turn your head toward the screen to maintain direct alignment.")
        elif result.gaze_pose.gaze_direction != "Center":
            tips.append(f"Refocus your eye gaze back to center (currently {result.gaze_pose.gaze_direction}).")

    if quality is not None:
        if quality.quality_label == "Dim":
            tips.append("Add soft front lighting — low light reduces landmark & Grad-CAM precision.")
        elif quality.quality_label == "Blurry":
            tips.append("Hold steady or clean the lens for sharper facial clarity.")

    if not tips:
        tips.append("Great alignment, steady eye contact, and clear focus — keep going!")
    return tips
