"""TensorFlow / Keras deep visual engagement analyzer & true Grad-CAM generator."""

from dataclasses import dataclass
from typing import Optional, Tuple

import cv2
import numpy as np


@dataclass
class TFAttentionResult:
    """Output from the TensorFlow MobileNetV2 + Grad-CAM analyzer."""

    deep_engagement_score: float  # 0 to 100
    face_clarity_score: float     # 0 to 100 (occlusion / sharpness indicator)
    upper_face_focus_ratio: float # 0 to 1 (share of Grad-CAM energy in eye/brow half)
    gradcam_norm: np.ndarray      # float32 (H, W) in [0, 1]
    gradcam_color: np.ndarray     # uint8 BGR (H, W, 3)
    summary_note: str


def compute_gradcam_metrics(
    cam_crop: np.ndarray,
    full_shape: Tuple[int, int],
    face_bbox: Tuple[int, int, int, int],
    feature_energy: float,
) -> TFAttentionResult:
    """Convert a normalized [0, 1] Grad-CAM crop into full-frame heatmap and deep metrics."""
    h, w = full_shape[:2]
    x1, y1, x2, y2 = face_bbox
    x1_c = max(0, x1)
    y1_c = max(0, y1)
    x2_c = min(w, max(x1_c + 2, x2))
    y2_c = min(h, max(y1_c + 2, y2))
    crop_w = x2_c - x1_c
    crop_h = y2_c - y1_c

    resized_cam = cv2.resize(cam_crop.astype(np.float32), (crop_w, crop_h), interpolation=cv2.INTER_CUBIC)
    resized_cam = np.clip(resized_cam, 0.0, 1.0)

    full_cam = np.zeros((h, w), dtype=np.float32)
    full_cam[y1_c:y2_c, x1_c:x2_c] = resized_cam
    # Smooth borders so Grad-CAM blends naturally into the full frame
    full_cam = cv2.GaussianBlur(full_cam, (0, 0), sigmaX=max(2.0, crop_w * 0.03))
    max_v = float(np.max(full_cam))
    if max_v > 1e-6:
        full_cam = np.clip(full_cam / max_v, 0.0, 1.0)

    # Upper-half (eyes & brows) vs lower-half activation share
    mid_y = max(1, crop_h // 2)
    upper_energy = float(np.mean(resized_cam[:mid_y, :]))
    total_energy = float(np.mean(resized_cam)) + 1e-6
    upper_ratio = float(np.clip((upper_energy * 0.5) / total_energy, 0.0, 1.0))

    # Feature richness / face clarity from conv activation magnitude & spatial contrast
    cam_std = float(np.std(resized_cam))
    clarity = float(np.clip(45.0 + 35.0 * min(feature_energy / 2.2, 1.0) + 45.0 * cam_std, 0.0, 100.0))

    # Deep engagement balances clarity and upper-face visual salience
    deep_engagement = float(np.clip(0.58 * clarity + 42.0 * min(upper_ratio / 0.55, 1.0), 0.0, 100.0))

    if upper_ratio >= 0.45 and clarity >= 65.0:
        note = "TF Grad-CAM: Strong neural focus on upper face (eyes/brows clear)"
    elif clarity < 50.0:
        note = "TF Grad-CAM: Low facial feature clarity (possible blur or occlusion)"
    else:
        note = "TF Grad-CAM: Balanced facial activation across face region"

    cam_u8 = np.uint8(np.round(full_cam * 255.0))
    cam_color = cv2.applyColorMap(cam_u8, cv2.COLORMAP_TURBO)

    return TFAttentionResult(
        deep_engagement_score=round(deep_engagement, 1),
        face_clarity_score=round(clarity, 1),
        upper_face_focus_ratio=round(upper_ratio, 3),
        gradcam_norm=full_cam,
        gradcam_color=cam_color,
        summary_note=note,
    )


class TFAttentionAnalyzer:
    """TensorFlow/Keras MobileNetV2 analyzer with real tf.GradientTape Grad-CAM."""

    def __init__(self, input_size: int = 160) -> None:
        self.input_size = input_size
        self._grad_model = None
        self._preprocess_fn = None

    def _ensure_model(self) -> None:
        if self._grad_model is not None:
            return
        import tensorflow as tf

        base = tf.keras.applications.MobileNetV2(
            input_shape=(self.input_size, self.input_size, 3),
            include_top=False,
            weights="imagenet",
        )
        base.trainable = False
        last_conv = base.get_layer("out_relu").output
        pooled = tf.keras.layers.GlobalAveragePooling2D()(last_conv)
        self._grad_model = tf.keras.Model(inputs=base.input, outputs=[last_conv, pooled])
        self._preprocess_fn = tf.keras.applications.mobilenet_v2.preprocess_input

    def analyze(
        self,
        rgb_image: np.ndarray,
        face_bbox: Optional[Tuple[int, int, int, int]],
    ) -> Optional[TFAttentionResult]:
        """Run TensorFlow MobileNetV2 + Grad-CAM on the detected face region."""
        if face_bbox is None:
            return None

        import tensorflow as tf

        self._ensure_model()
        h, w = rgb_image.shape[:2]
        x1, y1, x2, y2 = face_bbox
        x1_c, y1_c = max(0, x1), max(0, y1)
        x2_c, y2_c = min(w, max(x1_c + 4, x2)), min(h, max(y1_c + 4, y2))

        crop = rgb_image[y1_c:y2_c, x1_c:x2_c]
        if crop.size == 0:
            return None

        resized = cv2.resize(crop, (self.input_size, self.input_size), interpolation=cv2.INTER_AREA)
        batch = np.expand_dims(resized.astype(np.float32), axis=0)
        preprocessed = self._preprocess_fn(batch)
        tensor_in = tf.convert_to_tensor(preprocessed, dtype=tf.float32)

        with tf.GradientTape() as tape:
            conv_outputs, pooled_features = self._grad_model(tensor_in, training=False)
            # Target energy of strongest activated deep facial channels
            top_score = tf.reduce_mean(tf.square(pooled_features))

        grads = tape.gradient(top_score, conv_outputs)
        pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
        conv_map = conv_outputs[0]
        cam = tf.linalg.matvec(conv_map, pooled_grads)
        cam = tf.nn.relu(cam).numpy()

        max_cam = float(np.max(cam))
        if max_cam > 1e-6:
            cam = cam / max_cam
        else:
            cam = np.zeros_like(cam, dtype=np.float32)

        feature_energy = float(tf.reduce_mean(tf.abs(pooled_features)).numpy())
        return compute_gradcam_metrics(
            cam_crop=cam,
            full_shape=(h, w),
            face_bbox=(x1_c, y1_c, x2_c, y2_c),
            feature_energy=feature_energy,
        )
