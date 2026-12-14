"""Visual overlay rendering: landmarks, gaze vector, 3D pose, YOLO boxes, TF Grad-CAM & HUD."""

from dataclasses import dataclass
from typing import Optional, Tuple

import cv2
import numpy as np

from config import VISUAL_CFG
from modules.attention_engine import AttentionResult
from modules.gaze_pose_estimator import (
    LEFT_EYE_EAR_IDX,
    LEFT_IRIS_CENTER_IDX,
    RIGHT_EYE_EAR_IDX,
    RIGHT_IRIS_CENTER_IDX,
)


@dataclass
class RenderOptions:
    """Toggleable visual overlays for the annotated output image."""

    show_bbox: bool = True
    show_landmarks: bool = True
    show_gaze_arrow: bool = True
    show_pose_axes: bool = True
    show_heatmap: bool = False
    heatmap_mode: str = "hybrid"  # "hybrid", "gradcam", or "saliency"
    show_yolo_boxes: bool = True
    show_hud: bool = True
    heatmap_alpha: float = VISUAL_CFG.heatmap_alpha


def get_state_color(state_label: str) -> Tuple[int, int, int]:
    """Return BGR color associated with the classified attention state."""
    mapping = {
        "Highly Attentive": VISUAL_CFG.color_high,
        "Moderately Attentive": VISUAL_CFG.color_moderate,
        "Distracted": VISUAL_CFG.color_distracted,
        "Inattentive / Drowsy": VISUAL_CFG.color_drowsy,
    }
    return mapping.get(state_label, (160, 160, 160))


def _select_heatmap_layers(
    result: AttentionResult, target_hw: Tuple[int, int], mode: str
) -> Tuple[Optional[np.ndarray], Optional[np.ndarray]]:
    """Choose between Landmark Saliency, TensorFlow Grad-CAM, or Hybrid fusion."""
    h, w = target_hw
    sal = result.expression_saliency
    tf_res = result.tf_attention

    sal_norm = None
    if sal is not None:
        sal_norm = sal.heatmap_norm
        if sal_norm.shape[:2] != (h, w):
            sal_norm = cv2.resize(sal_norm, (w, h))

    tf_norm = None
    if tf_res is not None:
        tf_norm = tf_res.gradcam_norm
        if tf_norm.shape[:2] != (h, w):
            tf_norm = cv2.resize(tf_norm, (w, h))

    if mode == "gradcam" and tf_norm is not None:
        chosen = tf_norm
        color = cv2.applyColorMap(np.uint8(np.round(chosen * 255.0)), cv2.COLORMAP_TURBO)
        return chosen, color

    if mode == "hybrid" and sal_norm is not None and tf_norm is not None:
        chosen = np.clip(0.55 * sal_norm + 0.45 * tf_norm, 0.0, 1.0)
        color = cv2.applyColorMap(np.uint8(np.round(chosen * 255.0)), cv2.COLORMAP_JET)
        return chosen, color

    if sal_norm is not None:
        color = cv2.applyColorMap(np.uint8(np.round(sal_norm * 255.0)), cv2.COLORMAP_JET)
        return sal_norm, color

    if tf_norm is not None:
        color = cv2.applyColorMap(np.uint8(np.round(tf_norm * 255.0)), cv2.COLORMAP_TURBO)
        return tf_norm, color

    return None, None


def _blend_attention_heatmap(
    frame: np.ndarray, result: AttentionResult, alpha: float, mode: str
) -> np.ndarray:
    """Blend selected heatmap weighted by normalized intensity."""
    hm_norm, hm_color = _select_heatmap_layers(result, frame.shape[:2], mode)
    if hm_norm is None or hm_color is None:
        return frame

    weight = np.clip(hm_norm * float(alpha), 0.0, 0.85)[..., np.newaxis]
    blended = frame.astype(np.float32) * (1.0 - weight) + hm_color.astype(np.float32) * weight
    return np.clip(blended, 0, 255).astype(np.uint8)


def _draw_landmarks_and_iris(frame: np.ndarray, result: AttentionResult) -> None:
    """Draw subtle eye contours, key facial landmarks, and iris centers."""
    if result.face is None:
        return
    lm = result.face.landmarks_px

    for eye_idx in (LEFT_EYE_EAR_IDX, RIGHT_EYE_EAR_IDX):
        pts = np.round(lm[list(eye_idx), :2]).astype(np.int32)
        cv2.polylines(frame, [pts], isClosed=True, color=VISUAL_CFG.color_mesh, thickness=1, lineType=cv2.LINE_AA)

    for iris_idx in (LEFT_IRIS_CENTER_IDX, RIGHT_IRIS_CENTER_IDX):
        if lm.shape[0] > iris_idx:
            cx, cy = int(round(lm[iris_idx, 0])), int(round(lm[iris_idx, 1]))
            cv2.circle(frame, (cx, cy), 3, VISUAL_CFG.color_iris, -1, lineType=cv2.LINE_AA)

    for idx in (1, 152, 61, 291, 105, 334):
        px, py = int(round(lm[idx, 0])), int(round(lm[idx, 1]))
        cv2.circle(frame, (px, py), 2, VISUAL_CFG.color_mesh, -1, lineType=cv2.LINE_AA)


def _draw_pose_axes(frame: np.ndarray, result: AttentionResult) -> None:
    """Draw projected 3D head-pose X/Y/Z orientation axes from the nose tip."""
    gp = result.gaze_pose
    if gp is None or gp.pose_axis_points_2d is None or len(gp.pose_axis_points_2d) < 4:
        return

    origin = tuple(int(v) for v in gp.pose_axis_points_2d[0])
    x_pt = tuple(int(v) for v in gp.pose_axis_points_2d[1])
    y_pt = tuple(int(v) for v in gp.pose_axis_points_2d[2])
    z_pt = tuple(int(v) for v in gp.pose_axis_points_2d[3])

    cv2.line(frame, origin, x_pt, (0, 0, 255), 2, cv2.LINE_AA)
    cv2.line(frame, origin, y_pt, (0, 220, 0), 2, cv2.LINE_AA)
    cv2.line(frame, origin, z_pt, (255, 140, 0), 2, cv2.LINE_AA)


def _draw_gaze_arrow(frame: np.ndarray, result: AttentionResult) -> None:
    """Draw a 2D eye-gaze direction arrow from eye midpoint toward gaze target."""
    if result.face is None or result.gaze_pose is None:
        return
    lm = result.face.landmarks_px
    mid_x = int(round(0.5 * (lm[33, 0] + lm[263, 0])))
    mid_y = int(round(0.5 * (lm[33, 1] + lm[263, 1])))
    cv2.arrowedLine(
        frame,
        (mid_x, mid_y),
        result.gaze_pose.gaze_target_2d,
        VISUAL_CFG.color_gaze_arrow,
        2,
        tipLength=0.25,
        line_type=cv2.LINE_AA,
    )


def _draw_corner_bbox(
    frame: np.ndarray, bbox: Tuple[int, int, int, int], color: Tuple[int, int, int]
) -> None:
    """Draw sleek corner-accented face bounding box."""
    x1, y1, x2, y2 = bbox
    cv2.rectangle(frame, (x1, y1), (x2, y2), color, 1, lineType=cv2.LINE_AA)
    corner = max(12, min(28, (x2 - x1) // 5))
    t = 3
    for cx, cy, dx, dy in (
        (x1, y1, 1, 1),
        (x2, y1, -1, 1),
        (x1, y2, 1, -1),
        (x2, y2, -1, -1),
    ):
        cv2.line(frame, (cx, cy), (cx + dx * corner, cy), color, t, cv2.LINE_AA)
        cv2.line(frame, (cx, cy), (cx, cy + dy * corner), color, t, cv2.LINE_AA)


def _draw_yolo_boxes(frame: np.ndarray, result: AttentionResult) -> None:
    """Draw YOLOv8 bounding boxes for distractors and context objects."""
    yolo = result.yolo_scene
    if yolo is None:
        return

    for obj in yolo.objects:
        # Skip plain person box if it duplicates the primary face area visually; keep distractors/context crisp
        if obj.category == "person" and yolo.people_count == 1:
            continue
        x1, y1, x2, y2 = obj.bbox
        if obj.category == "distractor":
            color = (45, 55, 240)  # Alert Red-Orange
        elif obj.category == "person":
            color = (220, 180, 30)  # Teal/Amber for extra person
        else:
            color = (180, 210, 60)  # Cyan-Green for context objects

        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2, lineType=cv2.LINE_AA)
        tag = f"YOLO: {obj.label} ({obj.confidence:.0%})"
        (tw, th), _ = cv2.getTextSize(tag, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        ty = max(th + 8, y1)
        cv2.rectangle(frame, (x1, ty - th - 6), (x1 + tw + 8, ty), color, -1)
        cv2.putText(
            frame,
            tag,
            (x1 + 4, ty - 4),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.45,
            (255, 255, 255),
            1,
            cv2.LINE_AA,
        )


def _draw_hud(frame: np.ndarray, result: AttentionResult, accent: Tuple[int, int, int]) -> None:
    """Draw a semi-transparent modern telemetry header bar at the top of the frame."""
    h, w = frame.shape[:2]
    bar_h = min(46, max(34, int(h * 0.085)))
    overlay = frame.copy()
    cv2.rectangle(overlay, (0, 0), (w, bar_h), (14, 18, 26), -1)
    cv2.addWeighted(overlay, 0.78, frame, 0.22, 0, frame)

    if not result.face_detected or result.gaze_pose is None:
        text = "No Face Detected  |  Position face clearly in frame"
    else:
        gp = result.gaze_pose
        phone_flag = "  |  PHONE ALERT" if (result.yolo_scene and result.yolo_scene.phone_detected) else ""
        text = (
            f"{result.state_label} ({result.attention_score:.1f}%)  |  "
            f"{result.focus_persona}  |  Gaze: {gp.gaze_direction}{phone_flag}"
        )

    cv2.circle(frame, (16, bar_h // 2), 6, accent, -1, lineType=cv2.LINE_AA)
    cv2.putText(
        frame,
        text,
        (30, bar_h // 2 + 5),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.50 if w >= 540 else 0.38,
        (242, 246, 252),
        1,
        cv2.LINE_AA,
    )


def render_attention_overlay(
    bgr_frame: np.ndarray,
    result: AttentionResult,
    options: Optional[RenderOptions] = None,
) -> np.ndarray:
    """Render selected visual overlays onto a copy of the BGR frame."""
    opts = options or RenderOptions()
    canvas = bgr_frame.copy()
    accent = get_state_color(result.state_label)

    if opts.show_yolo_boxes:
        _draw_yolo_boxes(canvas, result)

    if result.face_detected and result.face is not None:
        if opts.show_heatmap:
            canvas = _blend_attention_heatmap(canvas, result, opts.heatmap_alpha, opts.heatmap_mode)
        if opts.show_landmarks:
            _draw_landmarks_and_iris(canvas, result)
        if opts.show_pose_axes:
            _draw_pose_axes(canvas, result)
        if opts.show_gaze_arrow:
            _draw_gaze_arrow(canvas, result)
        if opts.show_bbox:
            _draw_corner_bbox(canvas, result.face.bbox, accent)

    if opts.show_hud:
        _draw_hud(canvas, result, accent)

    return canvas
