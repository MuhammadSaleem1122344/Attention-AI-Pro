"""Face detection, 478-point 3D landmark extraction, and blendshapes via MediaPipe."""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import urllib.request

import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision
import numpy as np

from config import (
    FACE_LANDMARKER_MODEL_PATH,
    FACE_LANDMARKER_MODEL_URL,
    ensure_directories,
)


@dataclass
class FaceDetectionResult:
    """Structured face analysis output for a single detected face."""

    face_index: int
    bbox: Tuple[int, int, int, int]  # (x1, y1, x2, y2) in pixels
    landmarks_norm: np.ndarray  # shape (478, 3), normalized x, y, z
    landmarks_px: np.ndarray  # shape (478, 3), pixel x, pixel y, z * width
    blendshapes: Dict[str, float] = field(default_factory=dict)
    transform_matrix: Optional[np.ndarray] = None

    @property
    def bbox_area(self) -> int:
        x1, y1, x2, y2 = self.bbox
        return max(0, x2 - x1) * max(0, y2 - y1)

    @property
    def center_px(self) -> Tuple[int, int]:
        x1, y1, x2, y2 = self.bbox
        return ((x1 + x2) // 2, (y1 + y2) // 2)


def ensure_landmarker_model(model_path: Path = FACE_LANDMARKER_MODEL_PATH) -> Path:
    """Verify the Face Landmarker .task model exists, downloading it if missing."""
    ensure_directories()
    if not model_path.exists() or model_path.stat().st_size == 0:
        model_path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(FACE_LANDMARKER_MODEL_URL, str(model_path))
    return model_path


class FaceAnalyzer:
    """Extracts 478 3D facial/iris landmarks and 52 blendshapes using MediaPipe."""

    def __init__(
        self,
        model_path: Path = FACE_LANDMARKER_MODEL_PATH,
        max_faces: int = 3,
        min_detection_confidence: float = 0.5,
        min_presence_confidence: float = 0.5,
    ) -> None:
        resolved_path = ensure_landmarker_model(model_path)
        base_options = mp_python.BaseOptions(model_asset_path=str(resolved_path))
        options = vision.FaceLandmarkerOptions(
            base_options=base_options,
            running_mode=vision.RunningMode.IMAGE,
            num_faces=max_faces,
            output_face_blendshapes=True,
            output_facial_transformation_matrixes=True,
            min_face_detection_confidence=min_detection_confidence,
            min_face_presence_confidence=min_presence_confidence,
            min_tracking_confidence=0.5,
        )
        self._landmarker = vision.FaceLandmarker.create_from_options(options)

    def analyze(self, rgb_image: np.ndarray) -> List[FaceDetectionResult]:
        """Run face landmark and blendshape extraction on an RGB uint8 image."""
        if rgb_image is None or rgb_image.ndim != 3 or rgb_image.shape[2] != 3:
            raise ValueError("Expected an RGB image with shape (H, W, 3).")

        h, w = rgb_image.shape[:2]
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb_image))
        result = self._landmarker.detect(mp_image)

        if not result.face_landmarks:
            return []

        faces: List[FaceDetectionResult] = []
        blendshapes_list = result.face_blendshapes or []
        matrices_list = result.facial_transformation_matrixes or []

        for idx, lm_list in enumerate(result.face_landmarks):
            norm_arr = np.array([[lm.x, lm.y, lm.z] for lm in lm_list], dtype=np.float32)
            px_arr = np.empty_like(norm_arr)
            px_arr[:, 0] = norm_arr[:, 0] * w
            px_arr[:, 1] = norm_arr[:, 1] * h
            px_arr[:, 2] = norm_arr[:, 2] * w

            x1 = max(0, int(np.floor(np.min(px_arr[:, 0]))))
            y1 = max(0, int(np.floor(np.min(px_arr[:, 1]))))
            x2 = min(w - 1, int(np.ceil(np.max(px_arr[:, 0]))))
            y2 = min(h - 1, int(np.ceil(np.max(px_arr[:, 1]))))

            bs_dict: Dict[str, float] = {}
            if idx < len(blendshapes_list):
                bs_dict = {cat.category_name: float(cat.score) for cat in blendshapes_list[idx]}

            t_matrix = None
            if idx < len(matrices_list):
                t_matrix = np.array(matrices_list[idx], dtype=np.float32)

            faces.append(
                FaceDetectionResult(
                    face_index=idx,
                    bbox=(x1, y1, x2, y2),
                    landmarks_norm=norm_arr,
                    landmarks_px=px_arr,
                    blendshapes=bs_dict,
                    transform_matrix=t_matrix,
                )
            )

        faces.sort(key=lambda f: f.bbox_area, reverse=True)
        return faces

    def analyze_primary(self, rgb_image: np.ndarray) -> Optional[FaceDetectionResult]:
        """Return only the largest/most prominent detected face, or None."""
        faces = self.analyze(rgb_image)
        return faces[0] if faces else None

    def close(self) -> None:
        """Release MediaPipe FaceLandmarker resources."""
        if self._landmarker is not None:
            self._landmarker.close()
            self._landmarker = None

    def __enter__(self) -> "FaceAnalyzer":
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.close()
