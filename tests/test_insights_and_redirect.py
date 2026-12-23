"""AI improvement plan and the http->https browser redirect."""

from fastapi.testclient import TestClient

import server
from modules.insights import build_improvement_plan


def _rec(**kw):
    base = {
        "face_detected": True,
        "attention_score": 80.0,
        "fatigue_index": 20.0,
        "yolo_phone_detected": False,
        "drowsy_alert": False,
        "gaze_direction": "Center",
        "yaw": 0.0,
        "pitch": 0.0,
        "posture_distance": "Optimal",
        "yolo_people_count": 1,
        "yolo_distractors": "",
        "eye_openness_score": 85.0,
        "tf_face_clarity": 80.0,
        "stability_score": 80.0,
    }
    base.update(kw)
    return base


def _summary(records):
    scores = [r["attention_score"] for r in records]
    return {
        "avg_attention_score": sum(scores) / len(scores),
        "avg_fatigue_index": sum(r["fatigue_index"] for r in records) / len(records),
        "min_attention_score": min(scores),
        "max_attention_score": max(scores),
    }


def test_empty_session_plan_is_not_ready():
    plan = build_improvement_plan([], {})
    assert plan["ready"] is False
    assert plan["requirements"]


def test_good_session_gets_high_grade_and_strengths():
    recs = [_rec() for _ in range(10)]
    plan = build_improvement_plan(recs, _summary(recs))
    assert plan["grade"] in ("A", "B")
    assert plan["strengths"]
    assert not [r for r in plan["recommendations"] if r["priority"] == "high"]


def test_distracted_tired_session_gets_prioritized_actions():
    recs = [
        _rec(attention_score=35.0, fatigue_index=70.0, yolo_phone_detected=True,
             drowsy_alert=True, gaze_direction="Left")
        for _ in range(10)
    ]
    plan = build_improvement_plan(recs, _summary(recs))
    areas = [r["area"] for r in plan["recommendations"]]
    assert "Phone distraction" in areas
    assert "Fatigue & rest" in areas
    assert plan["recommendations"][0]["priority"] == "high"
    assert plan["grade"] in ("D", "E")
    assert plan["next_goals"]


def test_insights_endpoint_and_json_report_include_plan():
    client = TestClient(server.app)
    assert "recommendations" in client.get("/api/report/insights").json()
    assert "ai_improvement_plan" in client.get("/api/report/json").json()


def test_browser_page_on_lan_ip_redirects_to_https(monkeypatch):
    monkeypatch.setattr(server, "HTTPS_REDIRECT_PORT", 8443)
    client = TestClient(server.app, base_url="http://192.168.100.18:8000")
    resp = client.get("/live/", headers={"accept": "text/html"}, follow_redirects=False)
    assert resp.status_code == 307
    assert resp.headers["location"] == "https://192.168.100.18:8443/live/"

    # API calls (mobile app) and localhost pages are never redirected.
    assert client.get("/api/health", headers={"accept": "text/html"}).status_code == 200
    local = TestClient(server.app, base_url="http://localhost:8000")
    assert local.get("/live/", headers={"accept": "text/html"}, follow_redirects=False).status_code == 200


def test_tunnel_pages_with_forwarded_https_are_not_redirected(monkeypatch):
    monkeypatch.setattr(server, "HTTPS_REDIRECT_PORT", 8443)
    client = TestClient(server.app, base_url="http://demo.trycloudflare.com")
    resp = client.get(
        "/live/",
        headers={"accept": "text/html", "x-forwarded-proto": "https"},
        follow_redirects=False,
    )
    assert resp.status_code != 307
