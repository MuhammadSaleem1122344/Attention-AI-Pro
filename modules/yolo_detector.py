"""YOLOv8 object & distraction detection (cell phone, multiple people, desk context)."""

from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional, Tuple

import numpy as np

from config import MODELS_DIR, ensure_directories

# COCO class names of interest for attention & workspace auditing
ACTIVE_DISTRACTOR_LABELS = {"cell phone", "remote"}
CONTEXT_OBJECT_LABELS = {"laptop", "book", "bottle", "cup", "tv", "keyboard", "mouse"}
PERSON_LABEL = "person"


@dataclass
class YoloObject:
    """Single detected object from YOLOv8."""

    label: str
    confidence: float
    bbox: Tuple[int, int, int, int]  # (x1, y1, x2, y2)
    category: str  # "person", "distractor", "context"


@dataclass
class YoloSceneResult:
    """Scene-level distraction and crowd audit from YOLOv8."""

    objects: List[YoloObject] = field(default_factory=list)
    people_count: int = 0
    distractor_labels: List[str] = field(default_factory=list)
    context_labels: List[str] = field(default_factory=list)
    phone_detected: bool = False
    phone_near_face: bool = False
    multi_person_present: bool = False
    distraction_penalty: float = 0.0
    notes: List[str] = field(default_factory=list)


def _boxes_close_or_overlapping(
    box_a: Tuple[int, int, int, int],
    box_b: Tuple[int, int, int, int],
    margin_ratio: float = 0.65,
) -> bool:
    """Check if two bounding boxes overlap or sit within a face-scaled margin."""
    ax1, ay1, ax2, ay2 = box_a
    bx1, by1, bx2, by2 = box_b
    pad_x = int(max(20, (ax2 - ax1) * margin_ratio))
    pad_y = int(max(20, (ay2 - ay1) * margin_ratio))
    return not (
        bx2 < ax1 - pad_x
        or bx1 > ax2 + pad_x
        or by2 < ay1 - pad_y
        or by1 > ay2 + pad_y
    )


def evaluate_yolo_detections(
    objects: List[YoloObject],
    primary_face_bbox: Optional[Tuple[int, int, int, int]] = None,
) -> YoloSceneResult:
    """Compute distraction penalties and scene notes from raw YOLO object detections."""
    people_count = sum(1 for obj in objects if obj.category == "person")
    distractor_objs = [obj for obj in objects if obj.category == "distractor"]
    context_objs = [obj for obj in objects if obj.category == "context"]

    distractor_labels = sorted({obj.label for obj in distractor_objs})
    context_labels = sorted({obj.label for obj in context_objs})

    phone_objs = [obj for obj in distractor_objs if obj.label == "cell phone"]
    phone_detected = len(phone_objs) > 0
    phone_near_face = False
    if phone_detected and primary_face_bbox is not None:
        phone_near_face = any(
            _boxes_close_or_overlapping(primary_face_bbox, p.bbox) for p in phone_objs
        )

    multi_person = people_count > 1
    penalty = 0.0
    notes: List[str] = []

    if phone_near_face:
        penalty += 32.0
        notes.append("YOLO Alert: Cell phone detected near face / active handheld use")
    elif phone_detected:
        penalty += 22.0
        notes.append("YOLO Alert: Cell phone detected in workspace")
    elif distractor_labels:
        penalty += 12.0
        notes.append(f"YOLO Alert: Distractor object detected ({', '.join(distractor_labels)})")

    if multi_person:
        penalty += 8.0
        notes.append(f"YOLO Scene: {people_count} people in frame (potential background distraction)")

    if not notes:
        if context_labels:
            notes.append(f"YOLO Scene: Clean workspace ({', '.join(context_labels)})")
        else:
            notes.append("YOLO Scene: No distracting objects detected")

    return YoloSceneResult(
        objects=objects,
        people_count=people_count,
        distractor_labels=distractor_labels,
        context_labels=context_labels,
        phone_detected=phone_detected,
        phone_near_face=phone_near_face,
        multi_person_present=multi_person,
        distraction_penalty=min(45.0, penalty),
        notes=notes,
    )


class YoloDistractionDetector:
    """Runs Ultralytics YOLOv8n to detect phones, distractors, and crowd presence."""

    def __init__(
        self,
        model_path: Optional[Path] = None,
        conf_threshold: float = 0.35,
        imgsz: int = 480,
    ) -> None:
        ensure_directories()
        self.model_path = model_path or (MODELS_DIR / "yolov8n.pt")
        self.conf_threshold = conf_threshold
        self.imgsz = imgsz
        self._model = None

    def _ensure_model(self):
        if self._model is None:
            from ultralytics import YOLO

            self._model = YOLO(str(self.model_path))
        return self._model

    def detect(
        self,
        bgr_image: np.ndarray,
        primary_face_bbox: Optional[Tuple[int, int, int, int]] = None,
    ) -> YoloSceneResult:
        """Detect relevant workspace/distraction objects on a BGR image."""
        model = self._ensure_model()
        results = model.predict(
            source=bgr_image,
            conf=self.conf_threshold,
            imgsz=self.imgsz,
            verbose=False,
        )

        parsed: List[YoloObject] = []
        if results:
            res0 = results[0]
            names = res0.names or {}
            boxes = res0.boxes
            if boxes is not None and len(boxes) > 0:
                xyxy = boxes.xyxy.cpu().numpy()
                confs = boxes.conf.cpu().numpy()
                clss = boxes.cls.cpu().numpy().astype(int)
                for coords, conf, cls_id in zip(xyxy, confs, clss):
                    label = str(names.get(int(cls_id), cls_id))
                    if label == PERSON_LABEL:
                        cat = "person"
                    elif label in ACTIVE_DISTRACTOR_LABELS:
                        cat = "distractor"
                    elif label in CONTEXT_OBJECT_LABELS:
                        cat = "context"
                    else:
                        continue
                    x1, y1, x2, y2 = (int(round(v)) for v in coords)
                    parsed.append(
                        YoloObject(
                            label=label,
                            confidence=float(conf),
                            bbox=(x1, y1, x2, y2),
                            category=cat,
                        )
                    )

        return evaluate_yolo_detections(parsed, primary_face_bbox=primary_face_bbox)
