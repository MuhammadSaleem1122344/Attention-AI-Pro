"""Session logging, summary statistics, and JSON/CSV report generation."""

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd

from config import REPORTS_DIR, ensure_directories
from modules.attention_engine import AttentionResult


class SessionReporter:
    """Collects frame-by-frame AttentionResults and exports structured reports."""

    def __init__(self) -> None:
        self._records: List[Dict[str, Any]] = []

    @property
    def records(self) -> List[Dict[str, Any]]:
        return list(self._records)

    def clear(self) -> None:
        """Clear all logged attention records."""
        self._records.clear()

    def log_result(self, result: AttentionResult, source: str = "frame") -> Dict[str, Any]:
        """Append one AttentionResult to the session log and return the flat record."""
        gp = result.gaze_pose
        sal = result.expression_saliency
        yolo = result.yolo_scene
        tf_res = result.tf_attention

        record: Dict[str, Any] = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "step": len(self._records) + 1,
            "source": source,
            "mode": result.mode,
            "face_detected": result.face_detected,
            "attention_score": result.attention_score,
            "raw_score": result.raw_score,
            "state_label": result.state_label,
            "focus_persona": result.focus_persona,
            "fatigue_index": result.fatigue_index,
            "stability_score": result.stability_score,
            "posture_distance": result.posture_distance,
            "head_pose_score": result.component_scores.get("Head Pose", 0.0),
            "eye_gaze_score": result.component_scores.get("Eye Gaze", 0.0),
            "eye_openness_score": result.component_scores.get("Eye Openness", 0.0),
            "expression_score": result.component_scores.get("Expression", 0.0),
            "tf_deep_engagement": tf_res.deep_engagement_score if tf_res else None,
            "tf_face_clarity": tf_res.face_clarity_score if tf_res else None,
            "yolo_people_count": yolo.people_count if yolo else None,
            "yolo_phone_detected": yolo.phone_detected if yolo else False,
            "yolo_distractors": ", ".join(yolo.distractor_labels) if (yolo and yolo.distractor_labels) else "",
            "yaw": round(gp.yaw, 2) if gp else None,
            "pitch": round(gp.pitch, 2) if gp else None,
            "roll": round(gp.roll, 2) if gp else None,
            "gaze_direction": gp.gaze_direction if gp else None,
            "avg_ear": round(gp.avg_ear, 4) if gp else None,
            "mar": round(gp.mar, 4) if gp else None,
            "dominant_expression": sal.dominant_expression if sal else None,
            "blink_count": result.blink_count,
            "drowsy_alert": result.drowsy_alert,
            "reasons": " | ".join(result.reasons),
        }
        self._records.append(record)
        return record

    def get_summary(self) -> Dict[str, Any]:
        """Compute aggregate session metrics across all logged records."""
        if not self._records:
            return {
                "total_frames": 0,
                "faces_detected": 0,
                "avg_attention_score": 0.0,
                "avg_fatigue_index": 0.0,
                "min_attention_score": 0.0,
                "max_attention_score": 0.0,
                "drowsy_alerts": 0,
                "phone_alerts": 0,
                "total_blinks": 0,
                "state_distribution": {},
            }

        detected = [r for r in self._records if r["face_detected"]]
        scores = [r["attention_score"] for r in detected]
        fatigues = [r["fatigue_index"] for r in detected]
        state_counts: Dict[str, int] = {}
        for rec in self._records:
            lbl = rec["state_label"]
            state_counts[lbl] = state_counts.get(lbl, 0) + 1

        total = len(self._records)
        state_pct = {k: round((v / total) * 100.0, 1) for k, v in state_counts.items()}

        return {
            "total_frames": total,
            "faces_detected": len(detected),
            "avg_attention_score": round(sum(scores) / len(scores), 1) if scores else 0.0,
            "avg_fatigue_index": round(sum(fatigues) / len(fatigues), 1) if fatigues else 0.0,
            "min_attention_score": round(min(scores), 1) if scores else 0.0,
            "max_attention_score": round(max(scores), 1) if scores else 0.0,
            "drowsy_alerts": sum(1 for r in self._records if r["drowsy_alert"]),
            "phone_alerts": sum(1 for r in self._records if r["yolo_phone_detected"]),
            "total_blinks": max((r["blink_count"] for r in self._records), default=0),
            "state_distribution": state_pct,
        }

    def to_dataframe(self) -> pd.DataFrame:
        """Convert logged records to a pandas DataFrame."""
        return pd.DataFrame(self._records)

    def to_json_bytes(self) -> bytes:
        """Serialize summary and timeline records to UTF-8 JSON bytes."""
        payload = {
            "summary": self.get_summary(),
            "records": self._records,
        }
        return json.dumps(payload, indent=2).encode("utf-8")

    def to_csv_bytes(self) -> bytes:
        """Serialize logged records to UTF-8 CSV bytes."""
        df = self.to_dataframe()
        return df.to_csv(index=False).encode("utf-8")

    def export_json(self, output_path: Optional[Path] = None) -> Path:
        """Write JSON report to disk and return the saved file path."""
        ensure_directories()
        target = output_path or (
            REPORTS_DIR / f"attention_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
        )
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(self.to_json_bytes())
        return target

    def export_csv(self, output_path: Optional[Path] = None) -> Path:
        """Write CSV report to disk and return the saved file path."""
        ensure_directories()
        target = output_path or (
            REPORTS_DIR / f"attention_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
        )
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(self.to_csv_bytes())
        return target
