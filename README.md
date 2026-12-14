# AttentionAI Pro — Next.js + React + FastAPI Computer Vision Studio

A full-stack Computer Vision studio combining a **Next.js 15 + React 19 + TypeScript + Tailwind CSS** frontend with a **FastAPI + WebSocket** backend powered by **MediaPipe Face Landmarker**, **YOLOv8 Distraction Guard**, and **TensorFlow MobileNetV2 Grad-CAM**.

## Key Features

- **Next.js + React Professional Dashboard (`web/`)**: Dark-mode AI analytics studio with Sidebar Controls, 5 KPI Cards, Animated SVG Radial Gauge, Original vs. AI Split Comparison Slider, Grad-CAM & Saliency side-by-side viewer, YOLOv8 Audit Table, HTML5 Canvas Dual-Line Telemetry Chart, and JSON/CSV export.
- **FastAPI REST & Bidirectional WebSocket Backend (`server.py`)**: Serves the compiled Next.js UI (`web/out/`), handles `/api/analyze/photo`, and streams real-time webcam frames & live config updates over `/ws/attention`. Auto-selects the next free port if `8000` is already occupied.
- **Strict User-Only Photo Guard (`modules/user_guard.py`)**: Validates uploaded images so only clear human/user face pictures are accepted; non-user photos are rejected (HTTP `422`) and excluded from reports.
- **Multimodal CV Pipeline**:
  - **MediaPipe 478-Mesh + 52 Blendshapes**: Head Pose (`Yaw`, `Pitch`, `Roll`), Iris Gaze, EAR, MAR, blinks, yawning, and facial expressions.
  - **YOLOv8 (`modules/yolo_detector.py`)**: Detects cell phones, multiple people, and workspace objects with proximity-aware distraction penalties.
  - **TensorFlow Grad-CAM (`modules/tf_attention_net.py`)**: Deep convolutional visual engagement, face clarity, upper-face focus share, and true `tf.GradientTape` Grad-CAM saliency.

## How to Run

### Option 1: Single-Command Full-Stack Launch (Recommended)
Runs FastAPI + WebSocket + the built Next.js React frontend together, automatically picking a free port (`8000` or next available):
```powershell
.\.venv\Scripts\python.exe server.py
```
Then open the printed URL (e.g. `http://127.0.0.1:8000` or `http://127.0.0.1:8001`).

### Option 2: Next.js Dev Server + FastAPI Backend
Terminal 1 (Backend):
```powershell
.\.venv\Scripts\python.exe server.py
```
Terminal 2 (Next.js Hot-Reload Frontend on port 3000):
```powershell
cd web
npm.cmd run dev
```

### Run Tests
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
"# Attention-AI-Pro" 
