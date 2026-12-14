# AttentionAI Pro — Complete Project Documentation

**AttentionAI Pro** is a full-stack, multimodal Computer Vision & Deep Learning system that analyzes a user's photo or live webcam stream to measure **visual attention, engagement, fatigue, posture, workspace distractions, and neural saliency** in real time.

---

## 1. High-Level Architecture (End-to-End Flow)

1. **Frontend (Next.js 15 + React 19 + TypeScript + Tailwind CSS — `web/`)**:
   - Multi-page AI Studio (`/`, `/photo`, `/live`, `/analytics`) with a 3D animated neural backdrop, 3D glassmorphic cards, and a real-time 3D Head & Gaze Vector visualizer.
   - Communicates with the backend over **REST** (`POST /api/analyze/photo`, `/api/report/*`) and **WebSocket** (`WS /ws/attention`).
2. **API & Streaming Layer (`server.py` — FastAPI + Uvicorn)**:
   - Serves the compiled Next.js static export (`web/out/`), handles photo uploads, enforces the **User-Only Photo Guard**, processes live WebSocket camera frames in worker threads, and auto-selects a free port (`8000`, `8001`, ...) if port `8000` is occupied.
3. **Computer Vision & AI Pipeline (`modules/`)**:
   - **OpenCV + Pillow** (`input_handler.py`, `preprocessor.py`) -> EXIF correction, resizing, CLAHE lighting normalization.
   - **MediaPipe Face Landmarker** (`face_analyzer.py`, `gaze_pose_estimator.py`, `expression_saliency.py`) -> 478 3D landmarks, 52 blendshapes, Head Pose (`solvePnP`), Iris Eye Gaze, EAR, MAR, expression classification, and landmark saliency heatmap.
   - **Ultralytics YOLOv8** (`yolo_detector.py`) -> Workspace & distraction object detection (`cell phone`, `person`, `laptop`, `book`, etc.) + proximity penalties.
   - **TensorFlow / Keras MobileNetV2** (`tf_attention_net.py`) -> Deep visual engagement, face clarity, upper-face focus ratio, and true `tf.GradientTape` **Grad-CAM** heatmap.
   - **User Guard & Quality Telemetry** (`user_guard.py`) -> Strict human/user-face validation, sharpness & brightness metrics, and AI coaching tips.
   - **Attention Fusion Engine** (`attention_engine.py`) -> Weighted multimodal score (`0–100%`), Fatigue Index, Screen Posture Distance, Focus Persona, Stability Score, and video temporal tracking (EMA + blink/drowsiness counters).
   - **Visualizer & Reporter** (`visualizer.py`, `reporter.py`) -> Annotated overlays (3 heatmap modes, 3D axes, gaze arrow, YOLO boxes, HUD) and JSON/CSV session exports.

---

## 2. Technology Stack (What Was Used & Why)

| Layer | Technology | Role in This Project |
|---|---|---|
| **Frontend Framework** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS | Multi-page professional UI (`/`, `/photo`, `/live`, `/analytics`) |
| **3D & Animations** | HTML5 3D Perspective Canvas + CSS3 `preserve-3d` & Aurora Orbs | Interactive 3D neural backdrop & real-time 3D Head/Gaze wireframe |
| **Backend & Real-Time** | FastAPI, Uvicorn, WebSockets (`/ws/attention`) | Async REST API + bidirectional live camera streaming |
| **Facial Geometry** | MediaPipe `FaceLandmarker` (`478` 3D points + `52` blendshapes) | Head pose, iris gaze, EAR/MAR, facial expressions |
| **Object & Distraction AI** | Ultralytics `YOLOv8n` (`yolov8n.pt`) | Detects cell phones, multiple people, and desk context |
| **Deep Neural Saliency** | TensorFlow / Keras `MobileNetV2` + `tf.GradientTape` | True neural Grad-CAM heatmaps, face clarity & upper-face focus |
| **Image Processing** | OpenCV (`cv2`), NumPy, SciPy, Pillow | EXIF orientation fix, CLAHE lighting enhancement, `solvePnP`, overlays |
| **Reporting & Testing** | Pandas, Pytest (`27` tests) | Session logs, JSON/CSV exports, automated unit & integration tests |

---

## 3. Complete Module-by-Module Breakdown

### Backend & Core CV Modules
- **`config.py`**: Stores all thresholds (`yaw_attentive_max`, `pitch_attentive_max`, `ear_closed`, `ear_drowsy`, `mar_yawn`), fusion weights (`weights_photo`, `weights_video`), model paths, and overlay colors.
- **`modules/input_handler.py`**: Decodes uploaded image bytes/PIL images with automatic phone EXIF rotation fix (`ImageOps.exif_transpose`), validates BGR frames, and wraps OpenCV `WebcamStream`.
- **`modules/preprocessor.py`**: Downscales oversized frames while preserving aspect ratio (max `960x720`) and applies **CLAHE** on the `LAB` luminance channel so faces in dim lighting remain clear without color distortion.
- **`modules/face_analyzer.py`**: Runs MediaPipe `FaceLandmarker` (`assets/models/face_landmarker.task`) to return bounding boxes, 478 normalized & pixel 3D landmarks, 52 ARKit-style blendshapes, and transformation matrices.
- **`modules/gaze_pose_estimator.py`**:
  - **Head Pose**: Computes `Yaw`, `Pitch`, and `Roll` using `cv2.solvePnP` + `cv2.RQDecomp3x3` and projects 3D orientation axes.
  - **Eye Gaze**: Calculates normalized iris offsets (`468`, `473`) blended with `eyeLook*` blendshapes to classify `Center`, `Left`, `Right`, `Up`, or `Down`.
  - **EAR & MAR**: Measures Eye Aspect Ratio (blink/drowsiness) and Mouth Aspect Ratio (yawning).
- **`modules/expression_saliency.py`**: Maps blendshapes + EAR/MAR into 5 expression states (*Focused / Neutral, Engaged / Positive, Alert / Surprised, Confused / Furrowed, Tired / Drowsy*) and builds a face-masked Gaussian + Sobel **Landmark Attention Heatmap** with Region Attention Share (*Eyes & Gaze, Brows, Mouth, Head Center*).
- **`modules/yolo_detector.py`**: Runs **YOLOv8n** (`assets/models/yolov8n.pt`) to detect `cell phone`, `remote`, extra `person` count, and desk objects (`laptop`, `book`, `bottle`, `cup`). Checks if a phone is near the face (`phone_near_face`) and applies distraction penalties.
- **`modules/tf_attention_net.py`**: Crops the detected face, passes it through **TensorFlow MobileNetV2**, and computes gradients via `tf.GradientTape` on `out_relu` to produce a true **Grad-CAM** heatmap, `deep_engagement_score`, `face_clarity_score`, and `upper_face_focus_ratio`.
- **`modules/user_guard.py`**:
  - **User-Only Photo Guard (`validate_user_photo`)**: Strictly blocks any uploaded image that has no human face or an invalid/tiny face (`HTTP 422`), preventing non-user photos from entering analytics or reports.
  - **Image Quality (`compute_face_quality`)**: Measures sharpness (Laplacian variance) and brightness (`Good`, `Dim`, `Overexposed`, `Blurry`).
  - **Coaching (`generate_coaching_tips`)**: Produces tailored advice (e.g., remove phone, adjust posture distance, add front lighting, take a break).
- **`modules/attention_engine.py`**: Fuses all signals into:
  - **Attention Score (`0–100%`)** and State (`Highly Attentive`, `Moderately Attentive`, `Distracted`, `Inattentive / Drowsy`, `No Face Detected`)
  - **Fatigue Index (`0–100%`)**
  - **Posture Distance** (`Optimal`, `Too Close`, `Too Far`)
  - **Focus Persona** (`Deep Flow Focus`, `Phone Distracted`, `Visually Fatigued`, `Looking Away`, `Multi-Person Interference`, `Moderate Engagement`, `Attention Drifting`)
  - **Video Temporal Logic**: EMA score smoothing, natural blink counter, prolonged drowsiness alert, and Stability Score.
- **`modules/visualizer.py`**: Renders corner-accented face bounding boxes, eye/iris landmarks, 3D pose axes, gaze vector arrow, YOLO object boxes, 3 selectable heatmap modes (`hybrid`, `gradcam`, `saliency`), and a telemetry HUD bar.
- **`modules/reporter.py`**: Logs verified records and exports structured **JSON** and **CSV** reports.

### Server & Frontend Files
- **`server.py`**: FastAPI REST + WebSocket (`/ws/attention`) server with thread-locked CV inference, static Next.js multi-page serving (`/`, `/photo/`, `/live/`, `/analytics/`), and `find_available_port` auto-binding.
- **`web/src/`**:
  - `app/page.tsx` — Overview & 3D Studio Hub
  - `app/photo/page.tsx` — Complete User Photo Analysis Session page
  - `app/live/page.tsx` — Dedicated Live WebSocket Camera Studio page
  - `app/analytics/page.tsx` — Grad-CAM, YOLO Audit, Timeline & Reports page
  - `components/AnimatedBackdrop.tsx` — Interactive 3D neural node lattice & aurora orbs
  - `components/HeadPose3DWidget.tsx` — Live 3D wireframe head & gaze ray visualizer
  - `components/SplitCompareSlider.tsx` — Original vs. Annotated AI comparison slider
  - `components/RadialGauge.tsx`, `components/KpiStrip.tsx`, `components/SignalBars.tsx`, `components/GradCamPanel.tsx`, `components/YoloAuditPanel.tsx`, `components/TimelineReportsPanel.tsx`, `components/EngineControlsPanel.tsx`, `components/StudioShell.tsx`
  - `context/StudioContext.tsx` — Shared persistent state across all pages

---

## 4. API & WebSocket Endpoints

- `GET /api/health` — Engine availability & current session summary
- `POST /api/analyze/photo` — Multipart user photo upload + overlay options (`422` if non-user photo)
- `GET /api/session/summary` — Summary metrics & recent records
- `POST /api/session/reset` — Clear session logs
- `GET /api/report/json` & `GET /api/report/csv` — Downloadable reports
- `WS /ws/attention` — Bidirectional WebSocket (`frame`, `config`, `reset`, `ping` -> `telemetry`, `config_ack`, `reset_ack`, `pong`)

---

## 5. How to Run & Verify

- **Launch Full-Stack App (Next.js UI + FastAPI + WebSocket):**
  ```powershell
  .\.venv\Scripts\python.exe server.py
  ```
- **Run Automated Tests (27 tests covering CV math, User Guard, YOLO, TensorFlow Grad-CAM, REST, WebSocket, and Next.js routes):**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v
  ```
