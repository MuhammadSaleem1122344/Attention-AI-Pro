"""Tests for User-Only Photo Guard, FastAPI REST endpoints, WebSocket stream, and frontend."""

import base64
from io import BytesIO

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image

from modules.attention_engine import AttentionEngine
from modules.expression_saliency import analyze_expression_and_saliency
from modules.gaze_pose_estimator import estimate_gaze_and_pose
from modules.user_guard import compute_face_quality, generate_coaching_tips, validate_user_photo
import server
from server import app, find_available_port, pipeline
from tests.test_step4_signals import _make_synthetic_face


def _encode_png_bytes(width: int = 320, height: int = 240) -> bytes:
    img = Image.new("RGB", (width, height), color=(50, 90, 140))
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_user_guard_rejects_empty_faces_and_accepts_valid_face():
    rgb = np.full((480, 640, 3), 130, dtype=np.uint8)
    rejected = validate_user_photo(rgb, [])
    assert rejected.allowed is False
    assert "Only user face pictures are allowed" in rejected.reason

    face = _make_synthetic_face(img_w=640, img_h=480)
    accepted = validate_user_photo(rgb, [face])
    assert accepted.allowed is True
    assert accepted.face_count == 1
    assert accepted.face_area_ratio > 0.05


def test_coaching_tips_and_quality():
    rgb = np.random.randint(80, 170, (480, 640, 3), dtype=np.uint8)
    face = _make_synthetic_face(eye_open_offset=8.0)
    gp = estimate_gaze_and_pose(face, (480, 640))
    sal = analyze_expression_and_saliency(rgb, face, gp)
    res = AttentionEngine().evaluate(face, gp, sal, mode="photo", frame_shape=(480, 640))
    quality = compute_face_quality(rgb, face.bbox)
    tips = generate_coaching_tips(res, quality=quality)
    assert len(tips) >= 1


def test_fastapi_serves_frontend_and_health():
    client = TestClient(app)
    for route in ("/", "/photo/", "/live/", "/analytics/"):
        resp = client.get(route)
        assert resp.status_code == 200
        assert "AttentionAI Pro" in resp.text
        assert "/_next/" in resp.text

    # The legacy static frontend is optional; only check it when it is present.
    if server.FRONTEND_DIR.exists():
        assert client.get("/static/styles.css").status_code == 200
        assert client.get("/static/app.js").status_code == 200

    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    body = r_health.json()
    assert body["engines"]["websocket"] is True
    assert body["engines"]["user_only_guard"] is True

    free_port = find_available_port("127.0.0.1", 8000)
    assert isinstance(free_port, int) and free_port >= 8000


def test_photo_endpoint_analyzes_any_picture_by_default():
    pipeline.reporter.clear()
    client = TestClient(app)
    resp = client.post(
        "/api/analyze/photo",
        files={"file": ("landscape.png", _encode_png_bytes(), "image/png")},
        data={"use_yolo": "false", "use_tf": "false"},
    )
    assert resp.status_code == 200
    payload = resp.json()
    assert payload["allowed"] is True
    assert payload["face_detected"] is False
    assert payload["guard_note"] == "No clear face was found in this picture."
    assert payload["annotated_image"].startswith("data:image/")


def test_photo_endpoint_strict_mode_rejects_non_user_photo():
    pipeline.reporter.clear()
    client = TestClient(app)
    png_bytes = _encode_png_bytes()
    resp = client.post(
        "/api/analyze/photo",
        files={"file": ("landscape.png", png_bytes, "image/png")},
        data={"use_yolo": "false", "use_tf": "false", "strict_user_guard": "true"},
    )
    assert resp.status_code == 422
    payload = resp.json()
    assert payload["allowed"] is False
    assert "Only user face pictures are allowed" in payload["error"]
    # Rejected non-user images must NOT be logged into session history
    assert len(pipeline.reporter.records) == 0


def test_websocket_attention_stream_and_reports():
    pipeline.reporter.clear()
    client = TestClient(app)
    jpg_buf = BytesIO()
    Image.new("RGB", (320, 240), color=(90, 110, 130)).save(jpg_buf, format="JPEG")
    data_url = "data:image/jpeg;base64," + base64.b64encode(jpg_buf.getvalue()).decode("ascii")

    with client.websocket_connect("/ws/attention") as ws:
        ready = ws.receive_json()
        assert ready["type"] == "ready"

        ws.send_json({"type": "config", "config": {"use_yolo": False, "use_tf": False}})
        ack = ws.receive_json()
        assert ack["type"] == "config_ack"

        ws.send_json({"type": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "pong"

        ws.send_json({"type": "frame", "image": data_url})
        telemetry = ws.receive_json()
        assert telemetry["type"] == "telemetry"
        assert telemetry["face_detected"] is False
        assert telemetry["annotated_image"].startswith("data:image/jpeg;base64,")
        assert "latency_ms" in telemetry

        ws.send_json({"type": "reset"})
        reset_ack = ws.receive_json()
        assert reset_ack["type"] == "reset_ack"

    r_json = client.get("/api/report/json")
    r_csv = client.get("/api/report/csv")
    assert r_json.status_code == 200
    assert r_csv.status_code == 200
    assert client.post("/api/session/reset").status_code == 200
