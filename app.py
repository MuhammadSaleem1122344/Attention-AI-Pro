"""Professional Streamlit AI Dashboard: MediaPipe + YOLOv8 + TensorFlow Grad-CAM."""

import time
from typing import Optional

import cv2
import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from config import PREPROCESS_CFG, PreprocessConfig
from modules.attention_engine import AttentionEngine, AttentionResult
from modules.expression_saliency import analyze_expression_and_saliency
from modules.face_analyzer import FaceAnalyzer
from modules.gaze_pose_estimator import estimate_gaze_and_pose
from modules.input_handler import WebcamStream, load_image_from_bytes
from modules.preprocessor import preprocess_frame
from modules.reporter import SessionReporter
from modules.tf_attention_net import TFAttentionAnalyzer, TFAttentionResult
from modules.visualizer import RenderOptions, render_attention_overlay
from modules.yolo_detector import YoloDistractionDetector, YoloSceneResult

st.set_page_config(
    page_title="AttentionAI Pro — CV Engagement Studio",
    page_icon="🎯",
    layout="wide",
    initial_sidebar_state="expanded",
)

CUSTOM_CSS = """
<style>
    .block-container {
        padding-top: 1.4rem;
        padding-bottom: 2rem;
    }
    .hero-banner {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #0f2942 100%);
        border: 1px solid rgba(56, 189, 248, 0.25);
        border-radius: 14px;
        padding: 1.25rem 1.6rem;
        margin-bottom: 1.15rem;
        color: #f8fafc;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.22);
    }
    .hero-title {
        font-size: 1.65rem;
        font-weight: 700;
        margin: 0 0 0.3rem 0;
        letter-spacing: -0.02em;
    }
    .hero-sub {
        font-size: 0.92rem;
        color: #cbd5e1;
        margin: 0 0 0.75rem 0;
    }
    .badge-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .engine-badge {
        display: inline-block;
        padding: 0.22rem 0.65rem;
        border-radius: 999px;
        font-size: 0.76rem;
        font-weight: 600;
        background: rgba(56, 189, 248, 0.14);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #7dd3fc;
    }
    .engine-badge-off {
        background: rgba(148, 163, 184, 0.12);
        border: 1px solid rgba(148, 163, 184, 0.3);
        color: #94a3b8;
    }
    .kpi-card {
        background: #0f172a;
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 12px;
        padding: 0.85rem 1rem;
        color: #f1f5f9;
        margin-bottom: 0.6rem;
    }
    .kpi-label {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #94a3b8;
        margin-bottom: 0.2rem;
    }
    .kpi-value {
        font-size: 1.25rem;
        font-weight: 700;
        color: #f8fafc;
    }
    .insight-box {
        background: rgba(15, 23, 42, 0.65);
        border-left: 4px solid #38bdf8;
        border-radius: 8px;
        padding: 0.75rem 1rem;
        margin-top: 0.4rem;
    }
</style>
"""


@st.cache_resource
def get_face_analyzer() -> FaceAnalyzer:
    """Cache MediaPipe FaceAnalyzer across Streamlit reruns."""
    return FaceAnalyzer(max_faces=3)


@st.cache_resource
def get_yolo_detector() -> YoloDistractionDetector:
    """Cache YOLOv8n distraction detector across reruns."""
    return YoloDistractionDetector()


@st.cache_resource
def get_tf_analyzer() -> TFAttentionAnalyzer:
    """Cache TensorFlow MobileNetV2 Grad-CAM analyzer across reruns."""
    return TFAttentionAnalyzer(input_size=160)


def _init_session_state() -> None:
    if "photo_reporter" not in st.session_state:
        st.session_state.photo_reporter = SessionReporter()
    if "webcam_reporter" not in st.session_state:
        st.session_state.webcam_reporter = SessionReporter()
    if "webcam_engine" not in st.session_state:
        st.session_state.webcam_engine = AttentionEngine()
    if "webcam_running" not in st.session_state:
        st.session_state.webcam_running = False
    if "last_yolo_scene" not in st.session_state:
        st.session_state.last_yolo_scene = None
    if "last_tf_result" not in st.session_state:
        st.session_state.last_tf_result = None


def analyze_single_frame(
    bgr_frame: np.ndarray,
    analyzer: FaceAnalyzer,
    engine: AttentionEngine,
    mode: str,
    use_clahe: bool,
    render_opts: RenderOptions,
    yolo_detector: Optional[YoloDistractionDetector] = None,
    tf_analyzer: Optional[TFAttentionAnalyzer] = None,
    cached_yolo: Optional[YoloSceneResult] = None,
    cached_tf: Optional[TFAttentionResult] = None,
    run_heavy_models: bool = True,
) -> tuple[np.ndarray, AttentionResult]:
    """Run MediaPipe + optional YOLOv8 + optional TensorFlow Grad-CAM pipeline."""
    prep_cfg = PreprocessConfig(
        max_width=PREPROCESS_CFG.max_width,
        max_height=PREPROCESS_CFG.max_height,
        enable_clahe=use_clahe,
    )
    pre = preprocess_frame(bgr_frame, cfg=prep_cfg)
    primary_face = analyzer.analyze_primary(pre.rgb)
    face_bbox = primary_face.bbox if primary_face is not None else None

    yolo_scene = cached_yolo
    if yolo_detector is not None and run_heavy_models:
        yolo_scene = yolo_detector.detect(pre.bgr, primary_face_bbox=face_bbox)

    tf_result = cached_tf
    if tf_analyzer is not None and primary_face is not None and run_heavy_models:
        tf_result = tf_analyzer.analyze(pre.rgb, face_bbox=face_bbox)
    elif primary_face is None:
        tf_result = None

    if primary_face is None:
        result = engine.evaluate(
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

    annotated_bgr = render_attention_overlay(pre.bgr, result, options=render_opts)
    return annotated_bgr, result


def build_score_gauge(score: float, state_label: str) -> go.Figure:
    """Create a polished Plotly radial gauge for the 0-100% Attention Score."""
    if score >= 75:
        bar_color = "#22c55e"
    elif score >= 50:
        bar_color = "#eab308"
    elif score >= 30:
        bar_color = "#f97316"
    else:
        bar_color = "#ef4444"

    fig = go.Figure(
        go.Indicator(
            mode="gauge+number",
            value=score,
            number={"suffix": "%", "font": {"size": 38, "color": "#f8fafc"}},
            title={"text": state_label, "font": {"size": 17, "color": "#cbd5e1"}},
            gauge={
                "axis": {"range": [0, 100], "tickcolor": "#94a3b8"},
                "bar": {"color": bar_color},
                "bgcolor": "rgba(15, 23, 42, 0.5)",
                "steps": [
                    {"range": [0, 30], "color": "rgba(239, 68, 68, 0.16)"},
                    {"range": [30, 50], "color": "rgba(249, 115, 22, 0.16)"},
                    {"range": [50, 75], "color": "rgba(234, 179, 8, 0.16)"},
                    {"range": [75, 100], "color": "rgba(34, 197, 94, 0.16)"},
                ],
            },
        )
    )
    fig.update_layout(
        height=245,
        margin=dict(l=20, r=20, t=48, b=8),
        paper_bgcolor="rgba(0,0,0,0)",
        font=dict(color="#e2e8f0"),
    )
    return fig


def build_bar_chart(data: dict, title: str, color: str = "#38bdf8") -> go.Figure:
    """Create a clean dark-themed horizontal bar chart."""
    labels = list(data.keys())
    values = list(data.values())
    fig = go.Figure(
        go.Bar(
            x=values,
            y=labels,
            orientation="h",
            marker_color=color,
            text=[f"{v:.1f}%" for v in values],
            textposition="auto",
        )
    )
    fig.update_layout(
        title=dict(text=title, font=dict(size=14, color="#e2e8f0")),
        xaxis=dict(range=[0, 105], gridcolor="rgba(148,163,184,0.12)"),
        yaxis=dict(tickfont=dict(color="#cbd5e1")),
        height=240,
        margin=dict(l=10, r=18, t=38, b=10),
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        font=dict(color="#e2e8f0"),
    )
    return fig


def _render_kpi_strip(result: AttentionResult) -> None:
    """Render top KPI summary cards for a single AttentionResult."""
    c1, c2, c3, c4, c5 = st.columns(5)
    cards = [
        ("Attention Score", f"{result.attention_score:.1f}%"),
        ("Focus Persona", result.focus_persona),
        ("Fatigue Index", f"{result.fatigue_index:.1f}%"),
        ("Screen Posture", result.posture_distance),
        (
            "TF Deep Engagement",
            f"{result.tf_attention.deep_engagement_score:.1f}%"
            if result.tf_attention
            else "Off",
        ),
    ]
    for col, (label, val) in zip((c1, c2, c3, c4, c5), cards):
        col.markdown(
            f"""
            <div class="kpi-card">
                <div class="kpi-label">{label}</div>
                <div class="kpi-value">{val}</div>
            </div>
            """,
            unsafe_allow_html=True,
        )


def _render_hero_header(use_yolo: bool, use_tf: bool) -> None:
    yolo_cls = "engine-badge" if use_yolo else "engine-badge engine-badge-off"
    tf_cls = "engine-badge" if use_tf else "engine-badge engine-badge-off"
    yolo_txt = "YOLOv8 Object Guard: ON" if use_yolo else "YOLOv8 Object Guard: OFF"
    tf_txt = "TensorFlow MobileNetV2 Grad-CAM: ON" if use_tf else "TensorFlow Grad-CAM: OFF"
    st.markdown(
        f"""
        <div class="hero-banner">
            <div class="hero-title">🎯 AttentionAI Pro — Multimodal Computer Vision Studio</div>
            <div class="hero-sub">
                Real-time Facial Attention, Eye Gaze, 3D Head Pose, Fatigue Index, YOLOv8 Distraction Guard &amp; TensorFlow Grad-CAM Saliency
            </div>
            <div class="badge-row">
                <span class="engine-badge">MediaPipe 478-Mesh + 52 Blendshapes: ON</span>
                <span class="{yolo_cls}">{yolo_txt}</span>
                <span class="{tf_cls}">{tf_txt}</span>
            </div>
        </div>
        """,
        unsafe_allow_html=True,
    )


def _render_yolo_audit_tab(result: AttentionResult) -> None:
    """Display YOLOv8 object detection audit and distraction alerts."""
    yolo = result.yolo_scene
    if yolo is None:
        st.info("YOLOv8 Distraction Guard is currently disabled in the sidebar.")
        return

    if yolo.phone_detected:
        st.error(
            "⚠️ **Active Phone Distraction Detected!** Cell phone presence lowered the attention score."
        )
    elif yolo.multi_person_present:
        st.warning(f"👥 **{yolo.people_count} People Detected** in the frame.")
    else:
        st.success("✅ Workspace clear — no active distractor objects detected.")

    m1, m2, m3 = st.columns(3)
    m1.metric("People in Frame", yolo.people_count)
    m2.metric("Active Distractors", len(yolo.distractor_labels))
    m3.metric("Distraction Penalty", f"-{yolo.distraction_penalty:.1f} pts")

    if yolo.objects:
        rows = [
            {
                "Object": obj.label,
                "Category": obj.category.title(),
                "Confidence": f"{obj.confidence:.1%}",
                "Bounding Box": str(obj.bbox),
            }
            for obj in yolo.objects
        ]
        st.dataframe(pd.DataFrame(rows), use_container_width=True, hide_index=True)
    else:
        st.caption("No tracked COCO workspace objects detected in this frame.")


def _render_gradcam_tab(pre_bgr: np.ndarray, result: AttentionResult) -> None:
    """Display TensorFlow Grad-CAM vs Landmark Saliency heatmaps side by side."""
    if not result.face_detected:
        st.warning("No face detected — heatmaps require a visible face.")
        return

    col1, col2 = st.columns(2)
    with col1:
        st.subheader("TensorFlow MobileNetV2 Grad-CAM")
        if result.tf_attention is not None:
            tf_res = result.tf_attention
            overlay_tf = render_attention_overlay(
                pre_bgr,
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
            st.image(cv2.cvtColor(overlay_tf, cv2.COLOR_BGR2RGB), use_container_width=True)
            a, b, c = st.columns(3)
            a.metric("TF Engagement", f"{tf_res.deep_engagement_score:.1f}%")
            b.metric("Face Clarity", f"{tf_res.face_clarity_score:.1f}%")
            c.metric("Upper-Face Focus", f"{tf_res.upper_face_focus_ratio:.0%}")
            st.caption(tf_res.summary_note)
        else:
            st.info("Enable **TensorFlow Grad-CAM** in the sidebar to view neural activation maps.")

    with col2:
        st.subheader("Facial Landmark Attention Saliency")
        if result.expression_saliency is not None:
            overlay_sal = render_attention_overlay(
                pre_bgr,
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
            st.image(cv2.cvtColor(overlay_sal, cv2.COLOR_BGR2RGB), use_container_width=True)
            st.plotly_chart(
                build_bar_chart(
                    result.expression_saliency.region_attention_share,
                    "Facial Region Attention Share",
                    "#a855f7",
                ),
                use_container_width=True,
            )


def main() -> None:
    st.markdown(CUSTOM_CSS, unsafe_allow_html=True)
    _init_session_state()
    analyzer = get_face_analyzer()

    with st.sidebar:
        st.header("⚙️ Studio Controls")
        app_mode = st.radio("Input Mode", ["📷 Photo Analysis", "🎥 Live Webcam"])

        st.divider()
        st.subheader("🧠 AI Engines")
        use_yolo = st.toggle("YOLOv8 Distraction Guard", value=True)
        use_tf = st.toggle("TensorFlow Grad-CAM", value=True)
        heavy_interval = 1
        if app_mode == "🎥 Live Webcam":
            heavy_interval = st.slider(
                "YOLO/TF Refresh Interval (frames)",
                min_value=1,
                max_value=10,
                value=3,
                help="Runs MediaPipe every frame and YOLO/TensorFlow every N frames for smooth CPU FPS.",
            )

        st.divider()
        st.subheader("🎨 Visual Overlays")
        show_heatmap = st.toggle("Attention Heatmap Overlay", value=True)
        heatmap_mode_ui = st.selectbox(
            "Heatmap Mode",
            ["Hybrid (TF + Landmarks)", "TensorFlow Grad-CAM", "Landmark Saliency"],
            index=0,
        )
        hm_map = {
            "Hybrid (TF + Landmarks)": "hybrid",
            "TensorFlow Grad-CAM": "gradcam",
            "Landmark Saliency": "saliency",
        }
        heatmap_alpha = st.slider("Heatmap Opacity", 0.15, 0.75, 0.45, 0.05)
        show_yolo_boxes = st.checkbox("YOLO Object Boxes", value=True)
        show_landmarks = st.checkbox("Face Landmarks & Iris", value=True)
        show_gaze = st.checkbox("Eye Gaze Arrow", value=True)
        show_pose = st.checkbox("3D Head Pose Axes", value=True)
        show_bbox = st.checkbox("Face Corner Box", value=True)
        show_hud = st.checkbox("Telemetry Header HUD", value=True)

        st.divider()
        use_clahe = st.checkbox("CLAHE Lighting Enhancement", value=True)

        render_opts = RenderOptions(
            show_bbox=show_bbox,
            show_landmarks=show_landmarks,
            show_gaze_arrow=show_gaze,
            show_pose_axes=show_pose,
            show_heatmap=show_heatmap,
            heatmap_mode=hm_map[heatmap_mode_ui],
            show_yolo_boxes=show_yolo_boxes,
            show_hud=show_hud,
            heatmap_alpha=heatmap_alpha,
        )

    _render_hero_header(use_yolo=use_yolo, use_tf=use_tf)

    yolo_det = get_yolo_detector() if use_yolo else None
    tf_net = get_tf_analyzer() if use_tf else None

    if app_mode == "📷 Photo Analysis":
        up_col, snap_col = st.columns([2.2, 1.0])
        with up_col:
            uploaded = st.file_uploader(
                "Upload a portrait or workspace photo (JPG, PNG, WEBP)",
                type=["jpg", "jpeg", "png", "webp"],
            )
        with snap_col:
            with st.expander("📸 Browser Snapshot"):
                snap = st.camera_input("Take Snapshot")

        image_bytes: Optional[bytes] = None
        source_name = "uploaded_photo"
        if uploaded is not None:
            image_bytes = uploaded.getvalue()
            source_name = uploaded.name
        elif snap is not None:
            image_bytes = snap.getvalue()
            source_name = "browser_snapshot.jpg"

        if image_bytes is None:
            st.info(
                "Upload a face photo above (or take a snapshot) to run MediaPipe + YOLOv8 + TensorFlow Grad-CAM analysis."
            )
            return

        bgr_img = load_image_from_bytes(image_bytes)
        with st.spinner("Running Multimodal CV Pipeline (MediaPipe + YOLOv8 + TensorFlow)..."):
            pre_for_tabs = preprocess_frame(
                bgr_img,
                cfg=PreprocessConfig(enable_clahe=use_clahe),
            )
            photo_engine = AttentionEngine()
            annotated_bgr, result = analyze_single_frame(
                bgr_img,
                analyzer=analyzer,
                engine=photo_engine,
                mode="photo",
                use_clahe=use_clahe,
                render_opts=render_opts,
                yolo_detector=yolo_det,
                tf_analyzer=tf_net,
                run_heavy_models=True,
            )

        reporter: SessionReporter = st.session_state.photo_reporter
        reporter.log_result(result, source=source_name)

        _render_kpi_strip(result)

        tab_overview, tab_gradcam, tab_yolo, tab_reports = st.tabs(
            [
                "📊 Overview & Signals",
                "🔥 Grad-CAM & Saliency",
                "📦 YOLO Distraction Audit",
                "📄 Reports & History",
            ]
        )

        with tab_overview:
            left_col, right_col = st.columns([1.08, 1.12])
            with left_col:
                st.image(
                    cv2.cvtColor(annotated_bgr, cv2.COLOR_BGR2RGB),
                    caption=f"Multimodal Annotated Output — {source_name}",
                    use_container_width=True,
                )
            with right_col:
                st.plotly_chart(
                    build_score_gauge(result.attention_score, result.state_label),
                    use_container_width=True,
                )
                if result.face_detected and result.gaze_pose is not None:
                    gp = result.gaze_pose
                    m1, m2, m3, m4 = st.columns(4)
                    m1.metric("Gaze", gp.gaze_direction)
                    m2.metric("Yaw", f"{gp.yaw:+.1f}°")
                    m3.metric("Pitch", f"{gp.pitch:+.1f}°")
                    m4.metric("EAR / MAR", f"{gp.avg_ear:.2f} / {gp.mar:.2f}")

                st.plotly_chart(
                    build_bar_chart(result.component_scores, "Signal Contributions", "#38bdf8"),
                    use_container_width=True,
                )

            if result.face_detected and result.expression_saliency is not None:
                c_exp, c_why = st.columns([1.0, 1.1])
                with c_exp:
                    st.plotly_chart(
                        build_bar_chart(
                            result.expression_saliency.expression_scores,
                            f"Expression Profile ({result.expression_saliency.dominant_expression})",
                            "#14b8a6",
                        ),
                        use_container_width=True,
                    )
                with c_why:
                    st.subheader("Diagnostic Insights")
                    reasons_html = "".join(f"<li>{r}</li>" for r in result.reasons)
                    st.markdown(
                        f'<div class="insight-box"><ul>{reasons_html}</ul></div>',
                        unsafe_allow_html=True,
                    )

        with tab_gradcam:
            _render_gradcam_tab(pre_for_tabs.bgr, result)

        with tab_yolo:
            _render_yolo_audit_tab(result)

        with tab_reports:
            summary = reporter.get_summary()
            r1, r2, r3, r4 = st.columns(4)
            r1.metric("Photos Analyzed", summary["total_frames"])
            r2.metric("Avg Attention", f"{summary['avg_attention_score']}%")
            r3.metric("Avg Fatigue", f"{summary['avg_fatigue_index']}%")
            r4.metric("Phone Alerts", summary["phone_alerts"])
            st.dataframe(reporter.to_dataframe(), use_container_width=True, hide_index=True)

            d1, d2, d3 = st.columns([1, 1, 2])
            d1.download_button(
                "⬇ Download JSON Report",
                data=reporter.to_json_bytes(),
                file_name="photo_attention_report.json",
                mime="application/json",
            )
            d2.download_button(
                "⬇ Download CSV Report",
                data=reporter.to_csv_bytes(),
                file_name="photo_attention_report.csv",
                mime="text/csv",
            )
            if d3.button("🗑 Clear Photo History"):
                reporter.clear()
                st.rerun()

    else:
        # Live Webcam Studio
        cam_idx = st.sidebar.number_input("Camera Index", min_value=0, max_value=5, value=0, step=1)
        b1, b2, b3 = st.columns(3)
        if b1.button("▶ Start Live Session", type="primary", use_container_width=True):
            st.session_state.webcam_running = True
        if b2.button("⏹ Stop Session", use_container_width=True):
            st.session_state.webcam_running = False
        if b3.button("🔄 Reset Session Metrics", use_container_width=True):
            st.session_state.webcam_engine.reset()
            st.session_state.webcam_reporter.clear()
            st.session_state.last_yolo_scene = None
            st.session_state.last_tf_result = None

        kpi_slot = st.empty()
        vid_col, side_col = st.columns([1.28, 1.0])
        frame_slot = vid_col.empty()
        gauge_slot = side_col.empty()
        detail_slot = side_col.empty()
        chart_slot = st.empty()

        wc_reporter: SessionReporter = st.session_state.webcam_reporter
        wc_engine: AttentionEngine = st.session_state.webcam_engine

        if st.session_state.webcam_running:
            try:
                frame_counter = 0
                with WebcamStream(camera_index=int(cam_idx)) as cam:
                    while st.session_state.webcam_running:
                        frame = cam.read_frame(mirror=True)
                        run_heavy = (frame_counter % heavy_interval) == 0
                        annotated_bgr, result = analyze_single_frame(
                            frame,
                            analyzer=analyzer,
                            engine=wc_engine,
                            mode="video",
                            use_clahe=use_clahe,
                            render_opts=render_opts,
                            yolo_detector=yolo_det,
                            tf_analyzer=tf_net,
                            cached_yolo=st.session_state.last_yolo_scene,
                            cached_tf=st.session_state.last_tf_result,
                            run_heavy_models=run_heavy,
                        )
                        st.session_state.last_yolo_scene = result.yolo_scene
                        st.session_state.last_tf_result = result.tf_attention
                        frame_counter += 1

                        wc_reporter.log_result(result, source=f"webcam_{cam_idx}")

                        with kpi_slot.container():
                            _render_kpi_strip(result)

                        frame_slot.image(
                            cv2.cvtColor(annotated_bgr, cv2.COLOR_BGR2RGB),
                            channels="RGB",
                            use_container_width=True,
                        )

                        gauge_slot.plotly_chart(
                            build_score_gauge(result.attention_score, result.state_label),
                            use_container_width=True,
                            key=f"wc_gauge_{len(wc_reporter.records)}",
                        )

                        with detail_slot.container():
                            gp = result.gaze_pose
                            m1, m2, m3 = st.columns(3)
                            m1.metric("Gaze", gp.gaze_direction if gp else "-")
                            m2.metric("Blinks", result.blink_count)
                            m3.metric("Stability", f"{result.stability_score:.0f}%")
                            if result.drowsy_alert:
                                st.error("⚠️ Drowsiness Alert: Prolonged eye closure!")
                            if result.yolo_scene and result.yolo_scene.phone_detected:
                                st.warning("📱 Phone Distraction Detected!")
                            for r in result.reasons[:5]:
                                st.markdown(f"- {r}")

                        df = wc_reporter.to_dataframe()
                        if not df.empty:
                            recent = df.tail(120)[["step", "attention_score", "fatigue_index"]].set_index("step")
                            recent.columns = ["Attention %", "Fatigue %"]
                            chart_slot.line_chart(recent, height=210)

                        time.sleep(0.02)
            except RuntimeError as exc:
                st.session_state.webcam_running = False
                st.error(str(exc))
        else:
            st.info("Click **▶ Start Live Session** to begin real-time multimodal tracking.")

        summary = wc_reporter.get_summary()
        if summary["total_frames"] > 0:
            st.divider()
            st.subheader("Live Session Analytics & Export")
            s1, s2, s3, s4, s5 = st.columns(5)
            s1.metric("Frames", summary["total_frames"])
            s2.metric("Avg Attention", f"{summary['avg_attention_score']}%")
            s3.metric("Avg Fatigue", f"{summary['avg_fatigue_index']}%")
            s4.metric("Total Blinks", summary["total_blinks"])
            s5.metric("Phone Alerts", summary["phone_alerts"])

            ex1, ex2 = st.columns(2)
            ex1.download_button(
                "⬇ Download Session JSON",
                data=wc_reporter.to_json_bytes(),
                file_name="webcam_attention_report.json",
                mime="application/json",
            )
            ex2.download_button(
                "⬇ Download Session CSV",
                data=wc_reporter.to_csv_bytes(),
                file_name="webcam_attention_report.csv",
                mime="text/csv",
            )


if __name__ == "__main__":
    main()
