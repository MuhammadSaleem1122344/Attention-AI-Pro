"""Centralized configuration for the Facial Attention Detector."""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, Tuple


BASE_DIR: Path = Path(__file__).resolve().parent
ASSETS_DIR: Path = BASE_DIR / "assets"
MODELS_DIR: Path = ASSETS_DIR / "models"
REPORTS_DIR: Path = BASE_DIR / "reports"

FACE_LANDMARKER_MODEL_NAME: str = "face_landmarker.task"
FACE_LANDMARKER_MODEL_PATH: Path = MODELS_DIR / FACE_LANDMARKER_MODEL_NAME
FACE_LANDMARKER_MODEL_URL: str = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)


@dataclass(frozen=True)
class PreprocessConfig:
    max_width: int = 960
    max_height: int = 720
    enable_clahe: bool = True
    clahe_clip_limit: float = 2.0
    clahe_tile_grid_size: Tuple[int, int] = (8, 8)


@dataclass(frozen=True)
class ThresholdConfig:
    # Head pose angles (degrees)
    yaw_attentive_max: float = 18.0
    yaw_distracted_max: float = 35.0
    pitch_attentive_max: float = 15.0
    pitch_distracted_max: float = 30.0
    roll_tilt_max: float = 22.0

    # Eye Aspect Ratio (EAR) & Mouth Aspect Ratio (MAR)
    ear_closed: float = 0.19
    ear_drowsy: float = 0.23
    ear_fully_open: float = 0.30
    mar_yawn: float = 0.60

    # Gaze offset tolerance (normalized iris offset from eye center)
    gaze_center_tolerance: float = 0.18
    gaze_away_threshold: float = 0.32

    # Temporal settings (live webcam)
    blink_consec_frames: int = 2
    drowsy_consec_frames: int = 15
    ema_alpha: float = 0.35


@dataclass(frozen=True)
class ScoringConfig:
    weights_photo: Dict[str, float] = field(
        default_factory=lambda: {
            "head_pose": 0.32,
            "eye_gaze": 0.33,
            "eye_openness": 0.20,
            "expression": 0.15,
        }
    )
    weights_video: Dict[str, float] = field(
        default_factory=lambda: {
            "head_pose": 0.30,
            "eye_gaze": 0.32,
            "eye_openness": 0.23,
            "expression": 0.15,
        }
    )
    high_attention_min: float = 75.0
    moderate_attention_min: float = 50.0
    distracted_min: float = 30.0


@dataclass(frozen=True)
class VisualConfig:
    # Colors in BGR format for OpenCV
    color_high: Tuple[int, int, int] = (60, 200, 80)
    color_moderate: Tuple[int, int, int] = (0, 195, 255)
    color_distracted: Tuple[int, int, int] = (0, 130, 255)
    color_drowsy: Tuple[int, int, int] = (60, 60, 235)
    color_mesh: Tuple[int, int, int] = (200, 220, 200)
    color_iris: Tuple[int, int, int] = (255, 220, 0)
    color_gaze_arrow: Tuple[int, int, int] = (255, 180, 0)
    heatmap_alpha: float = 0.42


PREPROCESS_CFG = PreprocessConfig()
THRESHOLD_CFG = ThresholdConfig()
SCORING_CFG = ScoringConfig()
VISUAL_CFG = VisualConfig()


def ensure_directories() -> None:
    """Ensure required project folders exist."""
    for directory in (ASSETS_DIR, MODELS_DIR, REPORTS_DIR):
        directory.mkdir(parents=True, exist_ok=True)
