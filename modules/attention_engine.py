"""Attention fusion, scoring engine, YOLO/TF integration, fatigue & posture logic."""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import numpy as np

from config import SCORING_CFG, THRESHOLD_CFG, ScoringConfig, ThresholdConfig
from modules.expression_saliency import ExpressionSaliencyResult
from modules.face_analyzer import FaceDetectionResult
from modules.gaze_pose_estimator import GazePoseResult
from modules.tf_attention_net import TFAttentionResult
from modules.yolo_detector import YoloSceneResult


@dataclass
class AttentionResult:
    """Unified output produced by the AttentionEngine for a single frame or photo."""

    face_detected: bool
    mode: str  # "photo" or "video"
    attention_score: float
    raw_score: float
    state_label: str
    fatigue_index: float = 0.0
    stability_score: float = 100.0
    posture_distance: str = "Optimal"
    focus_persona: str = "No Face"
    component_scores: Dict[str, float] = field(default_factory=dict)
    reasons: List[str] = field(default_factory=list)
    blink_count: int = 0
    drowsy_alert: bool = False
    face: Optional[FaceDetectionResult] = None
    gaze_pose: Optional[GazePoseResult] = None
    expression_saliency: Optional[ExpressionSaliencyResult] = None
    yolo_scene: Optional[YoloSceneResult] = None
    tf_attention: Optional[TFAttentionResult] = None


def _score_head_pose(gaze_pose: GazePoseResult, cfg: ThresholdConfig) -> float:
    """Convert Yaw, Pitch, Roll deviations into a 0-100 head alignment score."""
    yaw_ratio = abs(gaze_pose.yaw) / max(1e-5, cfg.yaw_attentive_max)
    pitch_ratio = abs(gaze_pose.pitch) / max(1e-5, cfg.pitch_attentive_max)
    roll_ratio = abs(gaze_pose.roll) / max(1e-5, cfg.roll_tilt_max)

    combined_dev = 0.45 * yaw_ratio + 0.45 * pitch_ratio + 0.10 * roll_ratio
    if combined_dev <= 1.0:
        score = 100.0 - 18.0 * combined_dev
    elif combined_dev <= 2.0:
        score = 82.0 - 47.0 * (combined_dev - 1.0)
    else:
        score = max(0.0, 35.0 - 20.0 * (combined_dev - 2.0))
    return float(np.clip(score, 0.0, 100.0))


def _score_eye_gaze(
    gaze_pose: GazePoseResult, head_pose_score: float, cfg: ThresholdConfig
) -> float:
    """Convert normalized iris gaze vector into a 0-100 gaze focus score."""
    mag = float(np.hypot(gaze_pose.gaze_x, gaze_pose.gaze_y))
    tol = max(1e-5, cfg.gaze_center_tolerance)
    away = max(tol + 1e-5, cfg.gaze_away_threshold)

    if mag <= tol:
        score = 100.0 - 12.0 * (mag / tol)
    elif mag <= away:
        frac = (mag - tol) / (away - tol)
        score = 88.0 - 48.0 * frac
    else:
        excess = (mag - away) / away
        score = max(0.0, 40.0 - 35.0 * excess)

    if head_pose_score < 45.0:
        score = min(score, head_pose_score + 15.0)
    return float(np.clip(score, 0.0, 100.0))


def _score_eye_openness(
    gaze_pose: GazePoseResult,
    cfg: ThresholdConfig,
    ignore_brief_blink: bool = False,
) -> float:
    """Convert EAR and yawning state into a 0-100 alertness score."""
    ear = gaze_pose.avg_ear
    if ignore_brief_blink and gaze_pose.is_blinking:
        score = 80.0
    elif ear >= cfg.ear_fully_open:
        score = 100.0
    elif ear >= cfg.ear_drowsy:
        frac = (ear - cfg.ear_drowsy) / max(1e-5, cfg.ear_fully_open - cfg.ear_drowsy)
        score = 70.0 + 30.0 * frac
    elif ear >= cfg.ear_closed:
        frac = (ear - cfg.ear_closed) / max(1e-5, cfg.ear_drowsy - cfg.ear_closed)
        score = 25.0 + 45.0 * frac
    else:
        frac = ear / max(1e-5, cfg.ear_closed)
        score = 25.0 * max(0.0, frac)

    if gaze_pose.is_yawning:
        score -= 22.0
    return float(np.clip(score, 0.0, 100.0))


def _compute_fatigue_index(
    gaze_pose: GazePoseResult,
    saliency: ExpressionSaliencyResult,
    cfg: ThresholdConfig,
    drowsy_alert: bool,
) -> float:
    """Compute a 0-100 Fatigue / Cognitive Strain index from EAR, MAR, and expression."""
    ear_fatigue = float(
        np.clip((cfg.ear_fully_open - gaze_pose.avg_ear) / max(1e-5, cfg.ear_fully_open - cfg.ear_closed), 0.0, 1.0)
    )
    yawn_fatigue = 0.85 if gaze_pose.is_yawning else min(0.5, gaze_pose.mar * 0.5)
    expr_tired = saliency.expression_scores.get("Tired / Drowsy", 0.0) / 100.0
    expr_strain = saliency.expression_scores.get("Confused / Furrowed", 0.0) / 100.0

    fatigue = 100.0 * (0.45 * ear_fatigue + 0.25 * yawn_fatigue + 0.20 * expr_tired + 0.10 * expr_strain)
    if drowsy_alert:
        fatigue = max(fatigue, 82.0)
    return round(float(np.clip(fatigue, 0.0, 100.0)), 1)


def _evaluate_posture_distance(
    face: FaceDetectionResult, frame_shape: Optional[Tuple[int, int]]
) -> str:
    """Estimate ergonomic distance from camera based on face height ratio."""
    if frame_shape is None or frame_shape[0] <= 0:
        return "Optimal"
    frame_h = float(frame_shape[0])
    face_h = float(max(1, face.bbox[3] - face.bbox[1]))
    ratio = face_h / frame_h
    if ratio > 0.62:
        return "Too Close"
    if ratio < 0.16:
        return "Too Far"
    return "Optimal"


def _determine_focus_persona(
    score: float,
    fatigue: float,
    gaze_pose: GazePoseResult,
    yolo_scene: Optional[YoloSceneResult],
    drowsy_alert: bool,
    cfg: ThresholdConfig,
) -> str:
    """Assign an intuitive behavioral focus label combining all CV modalities."""
    if yolo_scene is not None and yolo_scene.phone_detected:
        return "Phone Distracted"
    if drowsy_alert or fatigue >= 70.0:
        return "Visually Fatigued"
    if abs(gaze_pose.yaw) > cfg.yaw_attentive_max or abs(gaze_pose.pitch) > cfg.pitch_attentive_max:
        return "Looking Away"
    if yolo_scene is not None and yolo_scene.multi_person_present and score < 75.0:
        return "Multi-Person Interference"
    if score >= 80.0 and fatigue < 35.0:
        return "Deep Flow Focus"
    if score >= 55.0:
        return "Moderate Engagement"
    return "Attention Drifting"


def _build_reasons(
    gaze_pose: GazePoseResult,
    saliency: ExpressionSaliencyResult,
    cfg: ThresholdConfig,
    drowsy_alert: bool,
    posture_distance: str,
    yolo_scene: Optional[YoloSceneResult],
    tf_attention: Optional[TFAttentionResult],
) -> List[str]:
    """Generate concise, human-readable explanations across MediaPipe, YOLO, and TensorFlow."""
    reasons: List[str] = []

    if abs(gaze_pose.yaw) > cfg.yaw_attentive_max or abs(gaze_pose.pitch) > cfg.pitch_attentive_max:
        reasons.append(
            f"Head turned away from camera (Yaw: {gaze_pose.yaw:+.1f}°, Pitch: {gaze_pose.pitch:+.1f}°)"
        )
    else:
        reasons.append(
            f"Head well aligned with camera (Yaw: {gaze_pose.yaw:+.1f}°, Pitch: {gaze_pose.pitch:+.1f}°)"
        )

    if gaze_pose.gaze_direction == "Center":
        reasons.append("Eye gaze centered on target")
    else:
        reasons.append(f"Eye gaze shifted {gaze_pose.gaze_direction}")

    if drowsy_alert or gaze_pose.is_blinking:
        reasons.append(f"Eyes closed or squinting (EAR: {gaze_pose.avg_ear:.2f})")
    elif gaze_pose.avg_ear < cfg.ear_drowsy:
        reasons.append(f"Signs of eye fatigue (EAR: {gaze_pose.avg_ear:.2f})")
    else:
        reasons.append(f"Eyes open and alert (EAR: {gaze_pose.avg_ear:.2f})")

    if gaze_pose.is_yawning:
        reasons.append(f"Yawning detected (MAR: {gaze_pose.mar:.2f})")

    reasons.append(f"Expression: {saliency.dominant_expression} | Posture: {posture_distance}")

    if tf_attention is not None:
        reasons.append(tf_attention.summary_note)

    if yolo_scene is not None:
        reasons.extend(yolo_scene.notes)

    return reasons


class AttentionEngine:
    """Computes attention scores, stability, fatigue, and temporal state."""

    def __init__(
        self,
        threshold_cfg: ThresholdConfig = THRESHOLD_CFG,
        scoring_cfg: ScoringConfig = SCORING_CFG,
    ) -> None:
        self.t_cfg = threshold_cfg
        self.s_cfg = scoring_cfg
        self._ema_score: Optional[float] = None
        self._closed_streak: int = 0
        self._blink_count: int = 0
        self._recent_scores: List[float] = []

    def reset(self) -> None:
        """Reset temporal counters, score history, and EMA smoothing state."""
        self._ema_score = None
        self._closed_streak = 0
        self._blink_count = 0
        self._recent_scores.clear()

    def _classify_state(
        self,
        score: float,
        gaze_pose: GazePoseResult,
        drowsy_alert: bool,
        mode: str,
    ) -> str:
        if drowsy_alert or (mode == "photo" and gaze_pose.is_blinking and gaze_pose.is_yawning):
            return "Inattentive / Drowsy"
        if mode == "photo" and gaze_pose.is_blinking and score < self.s_cfg.moderate_attention_min:
            return "Inattentive / Drowsy"
        if score >= self.s_cfg.high_attention_min:
            return "Highly Attentive"
        if score >= self.s_cfg.moderate_attention_min:
            return "Moderately Attentive"
        if score >= self.s_cfg.distracted_min:
            return "Distracted"
        return "Inattentive / Drowsy"

    def evaluate(
        self,
        face: Optional[FaceDetectionResult],
        gaze_pose: Optional[GazePoseResult],
        saliency: Optional[ExpressionSaliencyResult],
        mode: str = "photo",
        yolo_scene: Optional[YoloSceneResult] = None,
        tf_attention: Optional[TFAttentionResult] = None,
        frame_shape: Optional[Tuple[int, int]] = None,
    ) -> AttentionResult:
        """Fuse MediaPipe, TensorFlow, and YOLO signals into a unified AttentionResult."""
        if mode not in ("photo", "video"):
            raise ValueError(f"Unsupported mode '{mode}'. Expected 'photo' or 'video'.")

        if face is None or gaze_pose is None or saliency is None:
            if mode == "video":
                self._closed_streak = 0
            reasons = ["No clear face detected in frame."]
            if yolo_scene is not None:
                reasons.extend(yolo_scene.notes)
            return AttentionResult(
                face_detected=False,
                mode=mode,
                attention_score=0.0,
                raw_score=0.0,
                state_label="No Face Detected",
                fatigue_index=0.0,
                stability_score=0.0,
                posture_distance="Unknown",
                focus_persona="Away From Screen",
                component_scores={
                    "Head Pose": 0.0,
                    "Eye Gaze": 0.0,
                    "Eye Openness": 0.0,
                    "Expression": 0.0,
                },
                reasons=reasons,
                blink_count=self._blink_count,
                drowsy_alert=False,
                yolo_scene=yolo_scene,
                tf_attention=tf_attention,
            )

        drowsy_alert = False
        ignore_brief_blink = False
        if mode == "video":
            if gaze_pose.is_blinking:
                self._closed_streak += 1
            else:
                if self._closed_streak >= self.t_cfg.blink_consec_frames:
                    self._blink_count += 1
                self._closed_streak = 0

            drowsy_alert = self._closed_streak >= self.t_cfg.drowsy_consec_frames
            ignore_brief_blink = self._closed_streak < self.t_cfg.drowsy_consec_frames
        else:
            drowsy_alert = gaze_pose.is_blinking and gaze_pose.avg_ear < self.t_cfg.ear_closed * 0.85

        pose_score = _score_head_pose(gaze_pose, self.t_cfg)
        gaze_score = _score_eye_gaze(gaze_pose, pose_score, self.t_cfg)
        open_score = _score_eye_openness(
            gaze_pose, self.t_cfg, ignore_brief_blink=ignore_brief_blink
        )

        # Fuse MediaPipe expression score with TensorFlow deep engagement when available
        expr_score = float(np.clip(saliency.engagement_score, 0.0, 100.0))
        if tf_attention is not None:
            expr_score = float(np.clip(0.65 * expr_score + 0.35 * tf_attention.deep_engagement_score, 0.0, 100.0))

        weights = (
            self.s_cfg.weights_video if mode == "video" else self.s_cfg.weights_photo
        )
        raw_score = (
            weights["head_pose"] * pose_score
            + weights["eye_gaze"] * gaze_score
            + weights["eye_openness"] * open_score
            + weights["expression"] * expr_score
        )

        # Apply YOLO workspace distraction penalties (cell phone / crowd)
        if yolo_scene is not None and yolo_scene.distraction_penalty > 0:
            raw_score -= yolo_scene.distraction_penalty

        # Safety caps for strong distraction, cell phone use, or drowsiness
        if (
            abs(gaze_pose.yaw) > self.t_cfg.yaw_distracted_max
            or abs(gaze_pose.pitch) > self.t_cfg.pitch_distracted_max
        ):
            raw_score = min(raw_score, 44.0)
        if yolo_scene is not None and yolo_scene.phone_near_face:
            raw_score = min(raw_score, 42.0)
        if drowsy_alert:
            raw_score = min(raw_score, 28.0)

        raw_score = float(np.clip(raw_score, 0.0, 100.0))

        if mode == "video":
            if self._ema_score is None:
                self._ema_score = raw_score
            else:
                alpha = self.t_cfg.ema_alpha
                self._ema_score = alpha * raw_score + (1.0 - alpha) * self._ema_score
            final_score = float(self._ema_score)
            self._recent_scores.append(raw_score)
            if len(self._recent_scores) > 30:
                self._recent_scores.pop(0)
            stability = (
                max(0.0, 100.0 - float(np.std(self._recent_scores)) * 2.5)
                if len(self._recent_scores) >= 3
                else 100.0
            )
        else:
            final_score = raw_score
            stability = round(0.5 * pose_score + 0.5 * gaze_score, 1)

        final_score = round(final_score, 1)
        fatigue_index = _compute_fatigue_index(gaze_pose, saliency, self.t_cfg, drowsy_alert)
        posture_distance = _evaluate_posture_distance(face, frame_shape)
        focus_persona = _determine_focus_persona(
            final_score, fatigue_index, gaze_pose, yolo_scene, drowsy_alert, self.t_cfg
        )
        state_label = self._classify_state(final_score, gaze_pose, drowsy_alert, mode)
        reasons = _build_reasons(
            gaze_pose,
            saliency,
            self.t_cfg,
            drowsy_alert,
            posture_distance,
            yolo_scene,
            tf_attention,
        )

        component_scores = {
            "Head Pose": round(pose_score, 1),
            "Eye Gaze": round(gaze_score, 1),
            "Eye Openness": round(open_score, 1),
            "Expression": round(expr_score, 1),
        }
        if tf_attention is not None:
            component_scores["TF Deep Clarity"] = tf_attention.face_clarity_score
        if yolo_scene is not None:
            component_scores["Workspace Focus"] = round(max(0.0, 100.0 - yolo_scene.distraction_penalty * 2.0), 1)

        return AttentionResult(
            face_detected=True,
            mode=mode,
            attention_score=final_score,
            raw_score=round(raw_score, 1),
            state_label=state_label,
            fatigue_index=fatigue_index,
            stability_score=round(stability, 1),
            posture_distance=posture_distance,
            focus_persona=focus_persona,
            component_scores=component_scores,
            reasons=reasons,
            blink_count=self._blink_count if mode == "video" else 0,
            drowsy_alert=drowsy_alert,
            face=face,
            gaze_pose=gaze_pose,
            expression_saliency=saliency,
            yolo_scene=yolo_scene,
            tf_attention=tf_attention,
        )
