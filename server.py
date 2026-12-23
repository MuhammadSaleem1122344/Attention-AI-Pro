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
from modules.security import MAX_FRAME_CHARS, MAX_UPLOAD_BYTES, SECURITY_HEADERS, RateLimiter, client_ip
from modules.sessions import SessionStore, clean_session_id
from modules import whatsapp

# Keep uploaded pictures in memory only: by default Starlette spills uploads over 1 MB into a
# temporary file on disk. Raise that threshold above the upload limit so nothing touches disk.
from starlette.formparsers import MultiPartParser as _MultiPartParser

_MultiPartParser.spool_max_size = MAX_UPLOAD_BYTES + 1024 * 1024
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


def _env_on(name: str, default: str = "1") -> bool:
    return os.environ.get(name, default).strip().lower() not in ("0", "false", "no", "off")


# Turn heavy engines off on small servers (e.g. Render free plan: ENABLE_TF=0 ENABLE_YOLO=0).
TF_ENABLED = _env_on("ENABLE_TF")
YOLO_ENABLED = _env_on("ENABLE_YOLO")


class PipelineManager:
    """Thread-safe holder for MediaPipe, YOLOv8, TensorFlow, and session reporting."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._face_analyzer: Optional[FaceAnalyzer] = None
        self._yolo: Optional[YoloDistractionDetector] = None
        self._tf_net: Optional[TFAttentionAnalyzer] = None
        self.sessions = SessionStore()

    @property
    def reporter(self) -> SessionReporter:
        """The default (single-user) session, used when a client sends no session id."""
        return self.sessions.get(None)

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
        reporter: Optional[SessionReporter] = None,
    ) -> Dict[str, Any]:
        """Run full CV pipeline synchronously under thread lock."""
        t0 = time.perf_counter()
        reporter = reporter if reporter is not None else self.reporter
        use_clahe = bool(opts.get("use_clahe", True))
        use_yolo = bool(opts.get("use_yolo", True)) and YOLO_ENABLED
        use_tf = bool(opts.get("use_tf", True)) and TF_ENABLED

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

            reporter.log_result(result, source=source_name)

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
            "summary": reporter.get_summary(),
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
# Set when a public tunnel (PUBLIC=1) is running; the mobile app saves it as a backup server.
PUBLIC_URL: Optional[str] = None
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}

photo_limiter = RateLimiter(int(os.environ.get("PHOTO_RATE_PER_MIN", "40")))
whatsapp_limiter = RateLimiter(int(os.environ.get("WHATSAPP_RATE_PER_MIN", "10")))


def _session_id(request: Request) -> str:
    """Each browser/phone sends its own random id, so visitors never share results."""
    return clean_session_id(request.headers.get("x-session-id") or request.query_params.get("sid"))


def _reporter_for(request: Request) -> SessionReporter:
    return pipeline.sessions.get(_session_id(request))


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """Hardening headers on every response; API results (which contain the user's
    picture with overlays) are marked no-store so browsers and proxies never cache them."""
    response = await call_next(request)
    for key, value in SECURITY_HEADERS.items():
        response.headers.setdefault(key, value)
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.middleware("http")
async def redirect_browser_pages_to_https(request: Request, call_next):
    """Browsers only allow the camera on https:// or localhost. When a page is opened as
    http://<LAN-IP>:8000 (phone or another PC), send the browser to the HTTPS port instead.
    API and WebSocket calls (used by the mobile app) are never redirected."""
    if (
        HTTPS_REDIRECT_PORT
        and request.method == "GET"
        and request.url.scheme == "http"
        # Behind a tunnel / reverse proxy the public side is already https.
        and request.headers.get("x-forwarded-proto", "").lower() != "https"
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
async def health_check(request: Request):
    """Return engine status and current session summary."""
    return {
        "status": "ok",
        "engines": {
            "mediapipe": True,
            "yolov8": YOLO_ENABLED,
            "tensorflow_gradcam": TF_ENABLED,
            "websocket": True,
            "user_only_guard": True,
            "whatsapp_bot": whatsapp.credentials() is not None,
        },
        "mode": "full" if (TF_ENABLED and YOLO_ENABLED) else "lite",
        "privacy": {
            "images_stored": False,
            "filenames_stored": False,
            "sessions_isolated": True,
            "session_ttl_minutes": pipeline.sessions.ttl_seconds // 60,
        },
        "public_url": PUBLIC_URL,
        "summary": _reporter_for(request).get_summary(),
    }


@app.post("/api/analyze/photo")
async def analyze_photo(
    request: Request,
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
    if not photo_limiter.allow(client_ip(request.headers, request.client.host if request.client else "?")):
        raise HTTPException(status_code=429, detail="Too many photos in a short time. Please wait a minute.")

    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"Picture is too large (max {MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")

    try:
        bgr_img = load_image_from_bytes(raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Unsupported or corrupt image: {exc}")
    finally:
        # The picture lives only in memory for this request; it is never written to disk.
        del raw_bytes
    reporter = _reporter_for(request)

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
            source_name="Uploaded photo",  # the file name is never stored (it can contain personal info)
            opts=opts,
            run_heavy=True,
            strict_user_guard=strict_user_guard,
            reporter=reporter,
        )
    )
    result_dict.pop("_raw_yolo", None)
    result_dict.pop("_raw_tf", None)

    if not result_dict.get("allowed", False):
        return JSONResponse(status_code=422, content=result_dict)

    return result_dict


@app.get("/api/session/summary")
async def session_summary(request: Request):
    """Return aggregate summary and recent records for this visitor's session."""
    reporter = _reporter_for(request)
    return {
        "summary": reporter.get_summary(),
        "records": reporter.records[-50:],
    }


@app.post("/api/session/reset")
async def reset_session(request: Request):
    """Clear this visitor's logged session records."""
    reporter = _reporter_for(request)
    reporter.clear()
    return {"status": "cleared", "summary": reporter.get_summary()}


@app.get("/api/report/insights")
async def report_insights(request: Request):
    """AI improvement plan: grade, strengths, prioritized recommendations and next goals."""
    reporter = _reporter_for(request)
    return build_improvement_plan(reporter.records, reporter.get_summary())


@app.get("/api/report/json")
async def download_json_report(request: Request):
    """Download complete session report as JSON, including the AI improvement plan."""
    reporter = _reporter_for(request)
    records = reporter.records
    summary = reporter.get_summary()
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
async def download_csv_report(request: Request):
    """Download complete session report as CSV."""
    return Response(
        content=_reporter_for(request).to_csv_bytes(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="attention_report.csv"'},
    )


def _public_request_url(request: Request) -> str:
    """URL exactly as Twilio called it (the host's proxy terminates HTTPS)."""
    configured = os.environ.get("WHATSAPP_WEBHOOK_URL", "").strip()
    if configured:
        return configured
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    host = request.headers.get("x-forwarded-host", request.headers.get("host", request.url.netloc))
    query = f"?{request.url.query}" if request.url.query else ""
    return f"{proto}://{host}{request.url.path}{query}"


@app.post("/api/whatsapp/webhook")
async def whatsapp_webhook(request: Request):
    """Twilio WhatsApp webhook: analyze a selfie sent on WhatsApp and reply with the result.
    The picture is downloaded into memory, analyzed, and discarded; nothing is stored."""
    creds = whatsapp.credentials()
    if not creds:
        raise HTTPException(status_code=503, detail="WhatsApp bot is not configured on this server.")
    account_sid, auth_token = creds

    form = await request.form()
    params = {k: str(v) for k, v in form.items()}
    if not whatsapp.signature_valid(
        auth_token, _public_request_url(request), params, request.headers.get("x-twilio-signature", "")
    ):
        raise HTTPException(status_code=403, detail="Invalid Twilio signature.")

    sender = params.get("From", "unknown")
    if not whatsapp_limiter.allow(sender):
        reply = "⏳ Too many pictures in a short time. Please wait a minute and try again."
        return Response(content=whatsapp.twiml(reply), media_type="application/xml")

    media_url = params.get("MediaUrl0", "")
    media_type = params.get("MediaContentType0", "")
    if int(params.get("NumMedia", "0") or 0) < 1 or not media_type.startswith("image/"):
        return Response(content=whatsapp.twiml(whatsapp.HELP_TEXT), media_type="application/xml")

    try:
        raw = await anyio.to_thread.run_sync(lambda: whatsapp.download_media(media_url, account_sid, auth_token))
        bgr_img = load_image_from_bytes(raw)
        del raw
        result = await anyio.to_thread.run_sync(
            lambda: pipeline.process_frame_sync(
                bgr_frame=bgr_img,
                engine=AttentionEngine(),
                mode="photo",
                source_name="WhatsApp photo",
                opts={"use_yolo": True, "use_tf": False, "use_clahe": True},
                run_heavy=True,
                strict_user_guard=False,
                reporter=SessionReporter(),  # throwaway: WhatsApp results are not kept
            )
        )
        del bgr_img
        reply = whatsapp.format_result(result)
    except Exception:
        reply = "😕 Sorry, I couldn't read that picture. Please send a JPG or PNG selfie."
    return Response(content=whatsapp.twiml(reply), media_type="application/xml")


@app.websocket("/ws/attention")
async def websocket_attention(websocket: WebSocket):
    """Real-time WebSocket endpoint streaming webcam frames and receiving live telemetry."""
    await websocket.accept()
    ws_engine = AttentionEngine()
    ws_reporter = pipeline.sessions.get(websocket.query_params.get("sid"))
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
                if not img_data or not isinstance(img_data, str):
                    await websocket.send_json({"type": "error", "detail": "Missing image payload."})
                    continue
                if len(img_data) > MAX_FRAME_CHARS:
                    await websocket.send_json({"type": "error", "detail": "Frame is too large."})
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
                        reporter=ws_reporter,
                    )
                )
                del bgr_frame, img_data  # frames are never kept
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


def _find_cloudflared() -> Optional[str]:
    import shutil

    found = shutil.which("cloudflared")
    if found:
        return found
    for candidate in (
        Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "cloudflared" / "cloudflared.exe",
        Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")) / "cloudflared" / "cloudflared.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Links" / "cloudflared.exe",
    ):
        if candidate.exists():
            return str(candidate)
    return None


def start_public_tunnel(port: int):
    """Start a free Cloudflare quick tunnel to this server and print its https:// URL.

    The URL is a real, trusted https address, so the camera works in every browser
    (phone or PC) without certificate warnings. Returns the process, or None."""
    import atexit
    import re
    import subprocess

    exe = _find_cloudflared()
    if not exe:
        print("[WARN] PUBLIC=1 needs cloudflared. Install it with:")
        print("       winget install --id Cloudflare.cloudflared")
        return None

    proc = subprocess.Popen(
        [exe, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{port}"],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    atexit.register(lambda: proc.poll() is None and proc.terminate())

    def _watch() -> None:
        global PUBLIC_URL
        pattern = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")
        shown = False
        for line in proc.stdout:  # type: ignore[union-attr]
            match = pattern.search(line)
            if match and not shown:
                shown = True
                url = match.group(0)
                PUBLIC_URL = url
                print("")
                print("=" * 66)
                print(f"  PUBLIC LINK (camera works on any phone/PC):  {url}")
                print(f"  Live camera page:                           {url}/live/")
                print("  Anyone with this link can use the app. Stop the server to close it.")
                print("=" * 66, flush=True)

    threading.Thread(target=_watch, daemon=True).start()
    return proc


# Keep this catch-all last so it never shadows the routes above.
_PUBLIC_ROOT_FILES = {
    "manifest.webmanifest": "application/manifest+json",
    "og.png": "image/png",
    "icon.svg": "image/svg+xml",
    "icon-192.png": "image/png",
    "icon-512.png": "image/png",
    "favicon.ico": "image/x-icon",
}


@app.get("/{name}", include_in_schema=False)
async def serve_public_root_file(name: str):
    """Serve the web app's root files (PWA manifest, icons, link-preview image)."""
    media_type = _PUBLIC_ROOT_FILES.get(name)
    path = NEXT_EXPORT_DIR / name
    if media_type is None or not path.is_file():
        raise HTTPException(status_code=404, detail="Not found.")
    return FileResponse(str(path), media_type=media_type, headers={"Cache-Control": "public, max-age=86400"})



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

    if os.environ.get("PUBLIC", "0") == "1":
        start_public_tunnel(chosen_port)

    async def _serve_all():
        await asyncio.gather(*(s.serve() for s in servers))

    asyncio.run(_serve_all())
