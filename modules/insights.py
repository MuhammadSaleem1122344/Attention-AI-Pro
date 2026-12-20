"""AI improvement plan: turns a session's logged readings into a graded, prioritized action plan.

The plan is derived from the same signals the models produce (MediaPipe gaze/pose/eye openness,
YOLOv8 distractors, TensorFlow face clarity) and answers: "what do I need to do better?".
"""

from statistics import mean
from typing import Any, Dict, List, Optional

PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}


def _avg(values: List[Optional[float]]) -> Optional[float]:
    clean = [float(v) for v in values if v is not None]
    return round(mean(clean), 1) if clean else None


def _share(records: List[Dict[str, Any]], pred) -> float:
    """Percentage of records for which pred(record) is true."""
    if not records:
        return 0.0
    return round(100.0 * sum(1 for r in records if pred(r)) / len(records), 1)


def _grade(score: float) -> str:
    if score >= 85:
        return "A"
    if score >= 70:
        return "B"
    if score >= 55:
        return "C"
    if score >= 40:
        return "D"
    return "E"


def build_improvement_plan(records: List[Dict[str, Any]], summary: Dict[str, Any]) -> Dict[str, Any]:
    """Analyze session records and return grade, strengths, prioritized recommendations,
    setup requirements, and goals for the next session."""
    total = len(records)
    if total == 0:
        return {
            "ready": False,
            "grade": None,
            "focus_score": None,
            "headline": "No readings yet. Analyze a photo or run a live session to get your AI improvement plan.",
            "strengths": [],
            "recommendations": [],
            "requirements": _base_requirements(),
            "next_goals": [],
            "metrics": {},
        }

    faces = [r for r in records if r.get("face_detected")]
    face_rate = _share(records, lambda r: r.get("face_detected"))
    avg_att = summary.get("avg_attention_score") or 0.0
    avg_fat = summary.get("avg_fatigue_index") or 0.0
    phone_rate = _share(records, lambda r: r.get("yolo_phone_detected"))
    drowsy_rate = _share(records, lambda r: r.get("drowsy_alert"))
    off_gaze = _share(faces, lambda r: (r.get("gaze_direction") or "Center") != "Center")
    head_turned = _share(
        faces, lambda r: abs(r.get("yaw") or 0) > 18 or abs(r.get("pitch") or 0) > 15
    )
    too_close = _share(faces, lambda r: r.get("posture_distance") == "Too Close")
    too_far = _share(faces, lambda r: r.get("posture_distance") == "Too Far")
    crowd = _share(records, lambda r: (r.get("yolo_people_count") or 0) > 1)
    distractors = _share(records, lambda r: bool(r.get("yolo_distractors")))
    eye_open = _avg([r.get("eye_openness_score") for r in faces])
    clarity = _avg([r.get("tf_face_clarity") for r in faces])
    stability = _avg([r.get("stability_score") for r in faces])
    min_att = summary.get("min_attention_score") or 0.0
    max_att = summary.get("max_attention_score") or 0.0

    metrics = {
        "readings": total,
        "face_visible_pct": face_rate,
        "avg_attention": avg_att,
        "avg_fatigue": avg_fat,
        "phone_in_view_pct": phone_rate,
        "drowsy_pct": drowsy_rate,
        "gaze_off_center_pct": off_gaze,
        "head_turned_pct": head_turned,
        "too_close_pct": too_close,
        "too_far_pct": too_far,
        "other_people_pct": crowd,
        "distractor_pct": distractors,
        "eye_openness": eye_open,
        "face_clarity": clarity,
        "stability": stability,
    }

    recs: List[Dict[str, str]] = []

    def add(area: str, priority: str, finding: str, action: str, target: str) -> None:
        recs.append(
            {"area": area, "priority": priority, "finding": finding, "action": action, "target": target}
        )

    if face_rate < 80:
        add(
            "Camera framing",
            "high" if face_rate < 50 else "medium",
            f"Your face was visible in only {face_rate:.0f}% of readings.",
            "Place the camera at eye level, about an arm's length away, and keep your whole face inside the frame.",
            "Face visible in 95%+ of readings",
        )
    if phone_rate >= 5:
        add(
            "Phone distraction",
            "high" if phone_rate >= 20 else "medium",
            f"A phone was in view in {phone_rate:.0f}% of readings.",
            "Put the phone face-down out of reach, or turn on Focus / Do Not Disturb mode for the session.",
            "Phone in view under 2% of readings",
        )
    if avg_fat >= 40 or drowsy_rate >= 5:
        add(
            "Fatigue & rest",
            "high" if (avg_fat >= 65 or drowsy_rate >= 15) else "medium",
            f"Average fatigue is {avg_fat:.0f}% and drowsiness alerts fired in {drowsy_rate:.0f}% of readings.",
            "Use the 20-20-20 rule (every 20 min look 20 ft away for 20 s), take a 5-minute break each hour, drink water and get enough sleep.",
            "Average fatigue below 35%",
        )
    if eye_open is not None and eye_open < 55:
        add(
            "Eye strain",
            "medium",
            f"Eye openness is low ({eye_open:.0f}/100), a common sign of tired or strained eyes.",
            "Blink fully, lower screen brightness to match the room, and enable night light / blue-light filter in the evening.",
            "Eye openness score above 70",
        )
    if off_gaze >= 30:
        add(
            "Eye contact with screen",
            "high" if off_gaze >= 55 else "medium",
            f"Your gaze was away from the center in {off_gaze:.0f}% of readings.",
            "Keep the main work window in the center of the screen and close extra tabs, chats and notifications.",
            "Gaze centered in 75%+ of readings",
        )
    if head_turned >= 25:
        add(
            "Head posture",
            "medium",
            f"Your head was turned or tilted away in {head_turned:.0f}% of readings.",
            "Put the monitor straight in front of you with the top edge at eye level; avoid working from a side screen.",
            "Head turned away in under 10% of readings",
        )
    if too_close >= 25:
        add(
            "Sitting distance",
            "medium",
            f"You sat too close to the screen in {too_close:.0f}% of readings.",
            "Sit back so the screen is 50–70 cm (about an arm's length) away; increase font size instead of leaning in.",
            "Comfortable distance in 80%+ of readings",
        )
    elif too_far >= 25:
        add(
            "Sitting distance",
            "low",
            f"You were far from the camera in {too_far:.0f}% of readings.",
            "Move a little closer so the face fills about a third of the camera frame for accurate tracking.",
            "Comfortable distance in 80%+ of readings",
        )
    if clarity is not None and clarity < 55:
        add(
            "Lighting & camera quality",
            "medium",
            f"Face clarity is only {clarity:.0f}/100, which lowers model accuracy.",
            "Face a window or lamp (light in front of you, not behind), clean the camera lens and avoid strong backlight.",
            "Face clarity above 70",
        )
    if crowd >= 10 or distractors >= 20:
        add(
            "Environment",
            "low" if crowd < 25 else "medium",
            f"Other people were in view in {crowd:.0f}% and distracting objects in {distractors:.0f}% of readings.",
            "Choose a quiet spot, face a wall or plain background, and clear the desk of items you don't need.",
            "Distraction-free background",
        )
    if stability is not None and stability < 50:
        add(
            "Consistency",
            "low",
            f"Focus stability is {stability:.0f}/100 — attention rises and drops a lot.",
            "Work in focused blocks (e.g. 25 min work + 5 min break) with one task at a time.",
            "Stability score above 65",
        )
    if avg_att < 60 and not any(r["area"] in ("Eye contact with screen", "Phone distraction") for r in recs):
        add(
            "Overall attention",
            "high" if avg_att < 40 else "medium",
            f"Average attention is {avg_att:.0f}%.",
            "Set one clear goal before starting, silence notifications, and keep the camera session running to track progress.",
            "Average attention above 70%",
        )

    recs.sort(key=lambda r: PRIORITY_ORDER[r["priority"]])

    strengths: List[str] = []
    if avg_att >= 75:
        strengths.append(f"Strong average attention of {avg_att:.0f}%.")
    if phone_rate < 2:
        strengths.append("No phone distractions detected.")
    if avg_fat < 30 and drowsy_rate < 2:
        strengths.append("Low fatigue — you look rested and alert.")
    if faces and off_gaze < 20:
        strengths.append("Excellent eye contact with the screen.")
    if faces and head_turned < 10:
        strengths.append("Good, straight head posture.")
    if clarity is not None and clarity >= 70:
        strengths.append("Good lighting and camera clarity.")

    # Overall focus score: attention, penalized by fatigue and distraction.
    focus_score = max(
        0.0,
        min(100.0, avg_att - 0.25 * max(0.0, avg_fat - 30) - 0.3 * phone_rate - 0.2 * drowsy_rate),
    )
    if face_rate < 50:
        focus_score *= face_rate / 50.0
    focus_score = round(focus_score, 1)
    grade = _grade(focus_score)

    top = recs[0]["area"].lower() if recs else None
    if grade in ("A", "B"):
        headline = f"Grade {grade}: great session." + (
            f" Small gains are possible in {top}." if top else " Keep the same setup and habits."
        )
    else:
        headline = f"Grade {grade}: focus can improve." + (
            f" Start with {top} — it has the biggest impact." if top else ""
        )

    goals = [r["target"] for r in recs[:3]]
    if not goals:
        goals = ["Keep average attention above 80%", "Stay under 30% fatigue", "Zero phone alerts"]

    if total < 5:
        headline += " (Based on few readings — run a longer live session for a more reliable plan.)"

    return {
        "ready": True,
        "grade": grade,
        "focus_score": focus_score,
        "headline": headline,
        "strengths": strengths,
        "recommendations": recs,
        "requirements": _base_requirements(),
        "next_goals": goals,
        "metrics": metrics,
        "attention_range": [min_att, max_att],
    }


def _base_requirements() -> List[Dict[str, str]]:
    """What a user needs for accurate, high-quality results."""
    return [
        {"item": "Lighting", "detail": "Soft light in front of your face; avoid a bright window behind you."},
        {"item": "Camera position", "detail": "At eye level, 50–70 cm away, whole face in frame."},
        {"item": "Clear face", "detail": "No sunglasses, mask or hair covering the eyes."},
        {"item": "Stable network", "detail": "Phone and computer on the same Wi-Fi for smooth live tracking."},
        {"item": "Quiet workspace", "detail": "Phone away, plain background, no other people in view."},
        {"item": "Session length", "detail": "At least 2–5 minutes of live tracking for a reliable report."},
    ]
