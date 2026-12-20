"""FastAPI REST + WebSocket backend for AttentionAI Pro."""

import base64
import json
from dataclasses import asdict
import os
from pathlib import Path
import socket
import threading
import time
from typing import Any, Dict, Optional

import anyio
import cv2
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
import numpy as np

from config import BASE_DIR, PREPROCESS_CFG, PreprocessConfig
from modules.attention_engine import AttentionEngine, AttentionResult
from modules.expression_saliency import analyze_expression_and_saliency
from modules.face_analyzer import FaceAnalyzer
from modules.gaze_pose_estimator import estimate_gaze_and_pose
from modules.input_handler import load_image_from_bytes
from modules.insights import build_improvement_plan
from modules.preprocessor import preprocess_frame
from modules.reporter import SessionReporter
from modules.tf_attention_net import TFAttentionAnalyzer, TFAttentionResult
from modules.user_guard import (
    ImageQualityMetrics,
    UserPhotoValidation,
    compute_face_quality,
    generate_coaching_tips,
    validate_user_photo,
)
from modules.visualizer import RenderOptions, render_attention_overlay
from modules.yolo_detector import YoloDistractionDetector, YoloSceneResult

FRONTEND_DIR: Path = BASE_DIR / "frontend"
NEXT_EXPORT_DIR: Path = BASE_DIR / "web" / "out"


def _encode_bgr_to_data_url(bgr: np.ndarray, quality: int = 86) -> str:
    ok, buf = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        raise RuntimeError("Failed to encode image to JPEG.")
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


def _decode_data_url_to_bgr(data_url: str) -> np.ndarray:
    if "," in data_url:
        _, b64_part = data_url.split(",", 1)
    else:
        b64_part = data_url
    raw = base64.b64decode(b64_part)
    return load_image_from_bytes(raw)


class PipelineManager:
    """Thread-safe holder for MediaPipe, YOLOv8, TensorFlow, and session reporting."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._face_analyzer: Optional[FaceAnalyzer] = None
        self._yolo: Optional[YoloDistractionDetector] = None
        self._tf_net: Optional[TFAttentionAnalyzer] = None
        self.reporter = SessionReporter()

    def get_face_analyzer(self) -> FaceAnalyzer:
        if self._face_analyzer is None:
            self._face_analyzer = FaceAnalyzer(max_faces=3)
        return self._face_analyzer

    def get_yolo(self) -> YoloDistractionDetector:
        if self._yolo is None:
            self._yolo = YoloDistractionDetector()
        return self._yolo

    def get_tf(self) -> TFAttentionAnalyzer:
        if self._tf_net is None:
            self._tf_net = TFAttentionAnalyzer(input_size=160)
        return self._tf_net

    def process_frame_sync(
        self,
        bgr_frame: np.ndarray,
        engine: AttentionEngine,
        mode: str,
        source_name: str,
        opts: Dict[str, Any],
        cached_yolo: Optional[YoloSceneResult] = None,
        cached_tf: Optional[TFAttentionResult] = None,
        run_heavy: bool = True,
        strict_user_guard: bool = False,
    ) -> Dict[str, Any]:
        """Run full CV pipeline synchronously under thread lock."""
        t0 = time.perf_counter()
        use_clahe = bool(opts.get("use_clahe", True))
        use_yolo = bool(opts.get("use_yolo", True))
        use_tf = bool(opts.get("use_tf", True))

        render_opts = RenderOptions(
            show_bbox=bool(opts.get("show_bbox", True)),
            show_landmarks=bool(opts.get("show_landmarks", True)),
            show_gaze_arrow=bool(opts.get("show_gaze", True)),
            show_pose_axes=bool(opts.get("show_pose", True)),
            show_heatmap=bool(opts.get("show_heatmap", True)),
            heatmap_mode=str(opts.get("heatmap_mode", "hybrid")),
            show_yolo_boxes=bool(opts.get("show_yolo_boxes", True)),
            show_hud=bool(opts.get("show_hud", True)),
            heatmap_alpha=float(opts.get("heatmap_alpha", 0.45)),
        )

        prep_cfg = PreprocessConfig(
            max_width=PREPROCESS_CFG.max_width,
            max_height=PREPROCESS_CFG.max_height,
            enable_clahe=use_clahe,
        )
        pre = preprocess_frame(bgr_frame, cfg=prep_cfg)

        with self._lock:
            faces = self.get_face_analyzer().analyze(pre.rgb)
            primary_face = faces[0] if faces else None
            validation: UserPhotoValidation = validate_user_photo(pre.rgb, faces)

            # Photos are always analyzed; a failed face check becomes a note, not a rejection.
            guard_note = None
            if not validation.allowed:
                guard_note = (
                    "No clear face was found in this picture."
                    if validation.face_count == 0
                    else "The face in this picture is small or unclear."
                )
            if strict_user_guard and not validation.allowed:
                return {
                    "allowed": False,
                    "error": validation.reason,
                    "face_count": validation.face_count,
                    "quality": asdict(validation.quality),
                    "latency_ms": round((time.perf_counter() - t0) * 1000.0, 1),
                }

            face_bbox = primary_face.bbox if primary_face is not None else None
            quality: ImageQualityMetrics = (
                validation.quality
                if primary_face is not None
                else compute_face_quality(pre.rgb, None)
            )

            yolo_scene = cached_yolo if use_yolo else None
            if use_yolo and run_heavy:
                yolo_scene = self.get_yolo().detect(pre.bgr, primary_face_bbox=face_bbox)

            tf_result = cached_tf if (use_tf and primary_face is not None) else None
            if use_tf and primary_face is not None and run_heavy:
                tf_result = self.get_tf().analyze(pre.rgb, face_bbox=face_bbox)

            if primary_face is None:
                result: AttentionResult = engine.evaluate(
                    None,
                    None,
                    None,
                    mode=mode,
                    yolo_scene=yolo_scene,
                    tf_attention=None,
                    frame_shape=pre.rgb.shape[:2],
                )
            else:
                gaze_pose = estimate_gaze_and_pose(primary_face, pre.rgb.shape[:2])
                saliency = analyze_expression_and_saliency(pre.rgb, primary_face, gaze_pose)
                result = engine.evaluate(
                    primary_face,
                    gaze_pose,
                    saliency,
                    mode=mode,
                    yolo_scene=yolo_scene,
                    tf_attention=tf_result,
                    frame_shape=pre.rgb.shape[:2],
                )

            self.reporter.log_result(result, source=source_name)

        annotated_bgr = render_attention_overlay(pre.bgr, result, options=render_opts)
        tips = generate_coaching_tips(result, quality=quality, yolo_scene=yolo_scene)

        # Build extra heatmap comparison images for photo analysis
        gradcam_url = None
        saliency_url = None
        if mode == "photo" and result.face_detected:
            if result.tf_attention is not None:
                gc_bgr = render_attention_overlay(
                    pre.bgr,
                    result,
                    options=RenderOptions(
                        show_bbox=False,
                        show_landmarks=False,
                        show_gaze_arrow=False,
                        show_pose_axes=False,
                        show_heatmap=True,
                        heatmap_mode="gradcam",
                        show_yolo_boxes=False,
                        show_hud=False,
                        heatmap_alpha=0.58,
                    ),
                )
                gradcam_url = _encode_bgr_to_data_url(gc_bgr)
            if result.expression_saliency is not None:
                sal_bgr = render_attention_overlay(
                    pre.bgr,
                    result,
                    options=RenderOptions(
                        show_bbox=False,
                        show_landmarks=True,
                        show_gaze_arrow=False,
                        show_pose_axes=False,
                        show_heatmap=True,
                        heatmap_mode="saliency",
                        show_yolo_boxes=False,
                        show_hud=False,
                        heatmap_alpha=0.55,
                    ),
                )
                saliency_url = _encode_bgr_to_data_url(sal_bgr)

        gp = result.gaze_pose
        sal = result.expression_saliency

        payload: Dict[str, Any] = {
            "allowed": True,
            "guard_note": guard_note,
            "mode": mode,
            "source": source_name,
            "face_detected": result.face_detected,
            "face_count": len(faces),
            "attention_score": result.attention_score,
            "raw_score": result.raw_score,
            "state_label": result.state_label,
            "focus_persona": result.focus_persona,
            "fatigue_index": result.fatigue_index,
            "stability_score": result.stability_score,
            "posture_distance": result.posture_distance,
            "blink_count": result.blink_count,
            "drowsy_alert": result.drowsy_alert,
            "component_scores": result.component_scores,
            "reasons": result.reasons,
            "coaching_tips": tips,
            "quality": asdict(quality),
            "gaze_pose": (
                {
                    "yaw": round(gp.yaw, 2),
                    "pitch": round(gp.pitch, 2),
                    "roll": round(gp.roll, 2),
                    "gaze_x": round(gp.gaze_x, 3),
                    "gaze_y": round(gp.gaze_y, 3),
                    "gaze_direction": gp.gaze_direction,
                    "avg_ear": round(gp.avg_ear, 3),
                    "mar": round(gp.mar, 3),
                    "is_blinking": gp.is_blinking,
                    "is_yawning": gp.is_yawning,
                }
                if gp
                else None
            ),
            "expression": (
                {
                    "dominant": sal.dominant_expression,
                    "engagement_score": round(sal.engagement_score, 1),
                    "scores": sal.expression_scores,
                    "region_attention_share": sal.region_attention_share,
                }
                if sal
                else None
            ),
            "tf_attention": (
                {
                    "deep_engagement_score": result.tf_attention.deep_engagement_score,
                    "face_clarity_score": result.tf_attention.face_clarity_score,
                    "upper_face_focus_ratio": result.tf_attention.upper_face_focus_ratio,
                    "summary_note": result.tf_attention.summary_note,
                }
                if result.tf_attention
                else None
            ),
            "yolo_scene": (
                {
                    "people_count": result.yolo_scene.people_count,
                    "phone_detected": result.yolo_scene.phone_detected,
                    "phone_near_face": result.yolo_scene.phone_near_face,
                    "multi_person_present": result.yolo_scene.multi_person_present,
                    "distractor_labels": result.yolo_scene.distractor_labels,
                    "context_labels": result.yolo_scene.context_labels,
                    "distraction_penalty": result.yolo_scene.distraction_penalty,
                    "notes": result.yolo_scene.notes,
                    "objects": [asdict(o) for o in result.yolo_scene.objects],
                }
                if result.yolo_scene
                else None
            ),
            "original_image": _encode_bgr_to_data_url(pre.bgr) if mode == "photo" else None,
            "annotated_image": _encode_bgr_to_data_url(annotated_bgr),
            "gradcam_image": gradcam_url,
            "saliency_image": saliency_url,
            "summary": self.reporter.get_summary(),
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 1),
            "_raw_yolo": yolo_scene,
            "_raw_tf": tf_result,
        }
        return payload


pipeline = PipelineManager()

app = FastAPI(
    title="AttentionAI Pro API",
    description="Multimodal Computer Vision Backend (MediaPipe + YOLOv8 + TensorFlow Grad-CAM + WebSockets)",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Set at startup when the HTTPS listener is running (see __main__).
HTTPS_REDIRECT_PORT: Optional[int] = None
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}


@app.middleware("http")
async def redirect_browser_pages_to_https(request: Request, call_next):
    """Browsers only allow the camera on https:// or localhost. When a page is opened as
    http://<LAN-IP>:8000 (phone or another PC), send the browser to the HTTPS port instead.
    API and WebSocket calls (used by the mobile app) are never redirected."""
    if (
        HTTPS_REDIRECT_PORT
        and request.method == "GET"
        and request.url.scheme == "http"
        and not request.url.path.startswith(("/api", "/ws", "/_next", "/static"))
        and "text/html" in request.headers.get("accept", "")
    ):
        host = (request.url.hostname or "").lower()
        if host and host not in _LOCAL_HOSTS:
            target = request.url.replace(scheme="https", port=HTTPS_REDIRECT_PORT)
            return RedirectResponse(str(target), status_code=307)
    return await call_next(request)

if (NEXT_EXPORT_DIR / "_next").exists():
    app.mount("/_next", StaticFiles(directory=str(NEXT_EXPORT_DIR / "_next")), name="next_assets")
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


def _resolve_next_page(route_name: str) -> Optional[Path]:
    """Resolve an exported Next.js static HTML page safely."""
    clean = route_name.strip("/")
    candidates = (
        [NEXT_EXPORT_DIR / "index.html"]
        if not clean
        else [
            NEXT_EXPORT_DIR / clean / "index.html",
            NEXT_EXPORT_DIR / f"{clean}.html",
        ]
    )
    for path in candidates:
        if path.exists() and path.is_file():
            return path
    return None


@app.get("/")
async def serve_frontend():
    """Serve the built Next.js frontend if present, otherwise legacy static frontend."""
    next_index = _resolve_next_page("")
    if next_index is not None:
        return FileResponse(str(next_index))
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html not found.")
    return FileResponse(str(index_path))


@app.get("/photo")
@app.get("/photo/")
@app.get("/live")
@app.get("/live/")
@app.get("/analytics")
@app.get("/analytics/")
async def serve_next_subpages(request: Request):
    """Serve exported Next.js multi-page routes directly."""
    page_path = _resolve_next_page(request.url.path)
    if page_path is not None:
        return FileResponse(str(page_path))
    fallback = _resolve_next_page("")
    if fallback is not None:
        return FileResponse(str(fallback))
    raise HTTPException(status_code=404, detail="Next.js exported page not found.")


@app.get("/api/health")
async def health_check():
    """Return engine status and current session summary."""
    return {
        "status": "ok",
        "engines": {
            "mediapipe": True,
            "yolov8": True,
            "tensorflow_gradcam": True,
            "websocket": True,
            "user_only_guard": True,
        },
        "summary": pipeline.reporter.get_summary(),
    }


@app.post("/api/analyze/photo")
async def analyze_photo(
    file: UploadFile = File(...),
    use_yolo: bool = Form(True),
    use_tf: bool = Form(True),
    use_clahe: bool = Form(True),
    show_heatmap: bool = Form(True),
    heatmap_mode: str = Form("hybrid"),
    show_landmarks: bool = Form(True),
    show_gaze: bool = Form(True),
    show_pose: bool = Form(True),
    show_bbox: bool = Form(True),
    show_yolo_boxes: bool = Form(True),
    show_hud: bool = Form(True),
    heatmap_alpha: float = Form(0.45),
    strict_user_guard: bool = Form(False),
):
    """Analyze any uploaded photo. Pictures without a clear face are still analyzed and carry a
    `guard_note`; send strict_user_guard=true to reject them with 422 instead."""
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")

    try:
        bgr_img = load_image_from_bytes(raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Unsupported or corrupt image: {exc}")

    opts = {
        "use_yolo": use_yolo,
        "use_tf": use_tf,
        "use_clahe": use_clahe,
        "show_heatmap": show_heatmap,
        "heatmap_mode": heatmap_mode,
        "show_landmarks": show_landmarks,
        "show_gaze": show_gaze,
        "show_pose": show_pose,
        "show_bbox": show_bbox,
        "show_yolo_boxes": show_yolo_boxes,
        "show_hud": show_hud,
        "heatmap_alpha": heatmap_alpha,
    }

    photo_engine = AttentionEngine()
    result_dict = await anyio.to_thread.run_sync(
        lambda: pipeline.process_frame_sync(
            bgr_frame=bgr_img,
            engine=photo_engine,
            mode="photo",
            source_name=file.filename or "user_photo.jpg",
            opts=opts,
            run_heavy=True,
            strict_user_guard=strict_user_guard,
        )
    )
    result_dict.pop("_raw_yolo", None)
    result_dict.pop("_raw_tf", None)

    if not result_dict.get("allowed", False):
        return JSONResponse(status_code=422, content=result_dict)

    return result_dict


@app.get("/api/session/summary")
async def session_summary():
    """Return aggregate summary and recent records."""
    return {
        "summary": pipeline.reporter.get_summary(),
        "records": pipeline.reporter.records[-50:],
    }


@app.post("/api/session/reset")
async def reset_session():
    """Clear logged session records."""
    pipeline.reporter.clear()
    return {"status": "cleared", "summary": pipeline.reporter.get_summary()}


@app.get("/api/report/insights")
async def report_insights():
    """AI improvement plan: grade, strengths, prioritized recommendations and next goals."""
    records = pipeline.reporter.records
    return build_improvement_plan(records, pipeline.reporter.get_summary())


@app.get("/api/report/json")
async def download_json_report():
    """Download complete session report as JSON, including the AI improvement plan."""
    records = pipeline.reporter.records
    summary = pipeline.reporter.get_summary()
    payload = {
        "summary": summary,
        "ai_improvement_plan": build_improvement_plan(records, summary),
        "records": records,
    }
    return Response(
        content=json.dumps(payload, indent=2, default=str).encode("utf-8"),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="attention_report.json"'},
    )


@app.get("/api/report/csv")
async def download_csv_report():
    """Download complete session report as CSV."""
    return Response(
        content=pipeline.reporter.to_csv_bytes(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="attention_report.csv"'},
    )


@app.websocket("/ws/attention")
async def websocket_attention(websocket: WebSocket):
    """Real-time WebSocket endpoint streaming webcam frames and receiving live telemetry."""
    await websocket.accept()
    ws_engine = AttentionEngine()
    cached_yolo: Optional[YoloSceneResult] = None
    cached_tf: Optional[TFAttentionResult] = None
    frame_idx = 0
    ws_opts: Dict[str, Any] = {
        "use_yolo": True,
        "use_tf": True,
        "use_clahe": True,
        "show_heatmap": True,
        "heatmap_mode": "hybrid",
        "show_landmarks": True,
        "show_gaze": True,
        "show_pose": True,
        "show_bbox": True,
        "show_yolo_boxes": True,
        "show_hud": True,
        "heatmap_alpha": 0.45,
        "heavy_interval": 3,
    }

    await websocket.send_json({"type": "ready", "message": "WebSocket Attention Stream Connected"})

    try:
        while True:
            msg = await websocket.receive_json()
            msg_type = msg.get("type", "frame")

            if msg_type == "config":
                cfg_update = msg.get("config", {})
                if isinstance(cfg_update, dict):
                    ws_opts.update(cfg_update)
                await websocket.send_json({"type": "config_ack", "config": ws_opts})
                continue

            if msg_type == "reset":
                ws_engine.reset()
                cached_yolo = None
                cached_tf = None
                frame_idx = 0
                await websocket.send_json({"type": "reset_ack"})
                continue

            if msg_type == "ping":
                await websocket.send_json({"type": "pong", "ts": time.time()})
                continue

            if msg_type == "frame":
                if isinstance(msg.get("config"), dict):
                    ws_opts.update(msg["config"])
                img_data = msg.get("image")
                if not img_data:
                    await websocket.send_json({"type": "error", "detail": "Missing image payload."})
                    continue

                try:
                    bgr_frame = _decode_data_url_to_bgr(img_data)
                except Exception as exc:
                    await websocket.send_json({"type": "error", "detail": f"Invalid frame: {exc}"})
                    continue

                interval = max(1, int(ws_opts.get("heavy_interval", 3)))
                run_heavy = (frame_idx % interval) == 0
                frame_idx += 1

                payload = await anyio.to_thread.run_sync(
                    lambda: pipeline.process_frame_sync(
                        bgr_frame=bgr_frame,
                        engine=ws_engine,
                        mode="video",
                        source_name="ws_live_webcam",
                        opts=ws_opts,
                        cached_yolo=cached_yolo,
                        cached_tf=cached_tf,
                        run_heavy=run_heavy,
                        strict_user_guard=False,
                    )
                )
                cached_yolo = payload.pop("_raw_yolo", cached_yolo)
                cached_tf = payload.pop("_raw_tf", cached_tf)
                payload["type"] = "telemetry"
                payload["frame_idx"] = frame_idx
                await websocket.send_json(payload)

    except WebSocketDisconnect:
        return


def find_available_port(host: str = "127.0.0.1", preferred_port: int = 8000, max_tries: int = 20) -> int:
    """Return preferred_port if free, otherwise the next available TCP port."""
    for port in range(preferred_port, preferred_port + max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    return preferred_port


def clean_host(raw: str) -> str:
    """Accept sloppy HOST values such as 'http://192.168.1.5:8000/' and keep only the IP.
    Falls back to 0.0.0.0 (all network interfaces) when the address is not on this computer."""
    host = raw.strip().replace("http://", "").replace("https://", "").split("/")[0]
    if host.count(":") == 1:  # drop an accidental ':port'
        host = host.split(":")[0]
    if not host:
        return "0.0.0.0"
    if host in ("0.0.0.0", "localhost", "127.0.0.1"):
        return host
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.bind((host, 0))  # fails if this IP does not belong to this computer
        return host
    except OSError:
        print(f"[WARN] HOST={raw!r} is not an address of this computer. Using 0.0.0.0 instead.")
        return "0.0.0.0"


def lan_addresses() -> list:
    """IPv4 addresses a phone on the same Wi-Fi can use to reach this computer."""
    addrs = set()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))  # no packet is sent; just picks the outgoing interface
            addrs.add(s.getsockname()[0])
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            addrs.add(info[4][0])
    except OSError:
        pass
    return sorted(a for a in addrs if not a.startswith("127."))


CERT_DIR: Path = BASE_DIR / "certs"


def ensure_self_signed_cert(ips: list) -> Optional[tuple]:
    """Create (once) a self-signed certificate for this computer's LAN IPs.
    Browsers only allow camera access on https:// (or localhost), so phones and other
    computers opening the web app need HTTPS. Returns (certfile, keyfile) or None."""
    cert_file, key_file = CERT_DIR / "cert.pem", CERT_DIR / "key.pem"
    ips_file = CERT_DIR / "ips.txt"
    wanted = ",".join(sorted(set(ips)))
    if cert_file.exists() and key_file.exists() and ips_file.exists() and ips_file.read_text() == wanted:
        return str(cert_file), str(key_file)
    try:
        import datetime
        import ipaddress

        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.x509.oid import NameOID
    except ImportError:
        print("[WARN] HTTPS disabled: run  .venv\\Scripts\\python.exe -m pip install cryptography")
        return None

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "AttentionAI Pro (local)")])
    san = [x509.DNSName("localhost")] + [x509.IPAddress(ipaddress.ip_address(ip)) for ip in set(ips)]
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=825))
        .add_extension(x509.SubjectAlternativeName(san), critical=False)
        .sign(key, hashes.SHA256())
    )
    CERT_DIR.mkdir(exist_ok=True)
    key_file.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.TraditionalOpenSSL,
            serialization.NoEncryption(),
        )
    )
    cert_file.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    ips_file.write_text(wanted)
    return str(cert_file), str(key_file)


if __name__ == "__main__":
    import asyncio

    import uvicorn

    # Default to all interfaces so phones on the same Wi-Fi can connect.
    host = clean_host(os.environ.get("HOST", "0.0.0.0"))
    req_port = int(os.environ.get("PORT", "8000"))
    chosen_port = find_available_port(host, req_port)
    if chosen_port != req_port:
        print(f"[INFO] Port {req_port} is already in use. Binding to free port {chosen_port} instead.")

    local_only = host in ("127.0.0.1", "localhost")
    ips = [] if local_only else (lan_addresses() if host == "0.0.0.0" else [host])

    servers = [uvicorn.Server(uvicorn.Config(app, host=host, port=chosen_port, reload=False))]

    https_port = None
    if os.environ.get("HTTPS", "1") != "0" and not local_only:
        certs = ensure_self_signed_cert(ips)
        if certs:
            https_port = find_available_port(host, int(os.environ.get("HTTPS_PORT", "8443")))
            servers.append(
                uvicorn.Server(
                    uvicorn.Config(
                        app,
                        host=host,
                        port=https_port,
                        ssl_certfile=certs[0],
                        ssl_keyfile=certs[1],
                        reload=False,
                        log_level="warning",
                    )
                )
            )

    # Browser pages opened over http://<LAN-IP> are redirected to HTTPS so the camera works.
    HTTPS_REDIRECT_PORT = https_port

    print("")
    print("=" * 66)
    print(f"  AttentionAI Pro backend   http://{'127.0.0.1' if host == '0.0.0.0' else host}:{chosen_port}  (this computer)")
    if local_only:
        print("  [WARN] Bound to localhost only: phones cannot connect. Use HOST=0.0.0.0.")
    for ip in ips:
        print(f"  Mobile app address  ->    http://{ip}:{chosen_port}")
        if https_port:
            print(f"  Web app + camera    ->    https://{ip}:{https_port}")
    if https_port:
        print("  (On the first visit the browser warns about the certificate:")
        print("   tap Advanced -> Proceed. It is this computer's own certificate.)")
    print("=" * 66, flush=True)

    async def _serve_all():
        await asyncio.gather(*(s.serve() for s in servers))

    asyncio.run(_serve_all())
