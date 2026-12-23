"""Privacy and security: isolated sessions, no stored pictures or file names, limits, WhatsApp bot."""

from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image

import server
from modules import whatsapp
from modules.security import RateLimiter
from modules.sessions import DEFAULT_SESSION, SessionStore, clean_session_id
from server import app


def _png(width: int = 320, height: int = 240) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (width, height), color=(60, 100, 150)).save(buf, format="PNG")
    return buf.getvalue()


def _upload(client: TestClient, sid: str, name: str = "Ali Khan passport.png"):
    return client.post(
        "/api/analyze/photo",
        headers={"X-Session-Id": sid},
        files={"file": (name, _png(), "image/png")},
        data={"use_yolo": "false", "use_tf": "false"},
    )


def test_session_ids_are_sanitized():
    assert clean_session_id(None) == DEFAULT_SESSION
    assert clean_session_id("../../etc/passwd") == DEFAULT_SESSION
    assert clean_session_id("short") == DEFAULT_SESSION
    assert clean_session_id("a1b2c3d4-e5f6-7890") == "a1b2c3d4-e5f6-7890"


def test_session_store_expires_and_caps():
    store = SessionStore(ttl_seconds=0, max_sessions=3)
    first = store.get("visitor-aaaaaaaa")
    store._expire(10**9)  # everything idle -> removed
    assert store.get("visitor-aaaaaaaa") is not first
    for i in range(10):
        store.get(f"visitor-{i:08d}")
    assert len(store) <= 4  # cap + default


def test_visitors_do_not_see_each_other_and_file_names_are_not_stored():
    client = TestClient(app)
    a, b = "visitor-a-12345678", "visitor-b-12345678"
    client.post("/api/session/reset", headers={"X-Session-Id": a})
    client.post("/api/session/reset", headers={"X-Session-Id": b})

    resp = _upload(client, a)
    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "Uploaded photo"
    assert "Ali Khan" not in resp.text

    rec_a = client.get("/api/session/summary", headers={"X-Session-Id": a}).json()["records"]
    rec_b = client.get("/api/session/summary?sid=" + b).json()["records"]
    assert len(rec_a) == 1 and rec_a[0]["source"] == "Uploaded photo"
    assert rec_b == []
    # Report downloads use ?sid= (plain links cannot send headers).
    assert "Ali Khan" not in client.get(f"/api/report/csv?sid={a}").text


def test_api_responses_are_not_cached_and_have_security_headers():
    client = TestClient(app)
    resp = client.get("/api/health")
    assert resp.headers["Cache-Control"] == "no-store"
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"
    privacy = resp.json()["privacy"]
    assert privacy["images_stored"] is False and privacy["sessions_isolated"] is True


def test_too_large_upload_is_rejected(monkeypatch):
    monkeypatch.setattr(server, "MAX_UPLOAD_BYTES", 50)
    resp = _upload(TestClient(app), "visitor-big-1234567")
    assert resp.status_code == 413


def test_rate_limiter():
    rl = RateLimiter(limit=2, window=60)
    assert rl.allow("ip") and rl.allow("ip")
    assert not rl.allow("ip")
    assert rl.allow("other-ip")


def test_whatsapp_webhook_needs_configuration_and_valid_signature(monkeypatch):
    client = TestClient(app)
    monkeypatch.delenv("TWILIO_ACCOUNT_SID", raising=False)
    monkeypatch.delenv("TWILIO_AUTH_TOKEN", raising=False)
    assert client.post("/api/whatsapp/webhook", data={"Body": "hi"}).status_code == 503

    monkeypatch.setenv("TWILIO_ACCOUNT_SID", "AC123")
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "secret-token")
    url = "https://demo.example.com/api/whatsapp/webhook"
    monkeypatch.setenv("WHATSAPP_WEBHOOK_URL", url)
    params = {"Body": "hi", "From": "whatsapp:+10000000000", "NumMedia": "0"}

    bad = client.post("/api/whatsapp/webhook", data=params, headers={"X-Twilio-Signature": "nope"})
    assert bad.status_code == 403

    sig = whatsapp.expected_signature("secret-token", url, params)
    ok = client.post("/api/whatsapp/webhook", data=params, headers={"X-Twilio-Signature": sig})
    assert ok.status_code == 200
    assert "<Response><Message>" in ok.text and "selfie" in ok.text


def test_whatsapp_only_downloads_from_twilio():
    try:
        whatsapp.download_media("https://evil.example.com/x.jpg", "AC1", "t")
    except ValueError:
        pass
    else:
        raise AssertionError("non-Twilio media URL must be refused")


def test_whatsapp_reply_format():
    text = whatsapp.format_result(
        {
            "face_detected": True,
            "attention_score": 82,
            "state_label": "Focused",
            "focus_persona": "Deep Worker",
            "fatigue_index": 12,
            "gaze_pose": {"gaze_direction": "center", "yaw": 2, "pitch": -3},
            "yolo_scene": {"phone_detected": True},
            "coaching_tips": ["Sit up straight", "Good light"],
        }
    )
    assert "82%" in text and "phone" in text and "not saved" in text
    assert "not saved" in whatsapp.format_result({"face_detected": False})
