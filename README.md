# AttentionAI Pro

**Attention, gaze, head-pose and fatigue analysis from a photo or a live camera — with a web app, a mobile app and an AI improvement plan.**

AttentionAI Pro looks at a person's face through the camera and estimates how focused they are. It tracks where the eyes look, how the head is turned, how open the eyes are (fatigue and drowsiness), facial expression, and whether a phone or other people are in view. At the end of a session it grades the session and writes a prioritized plan of what to improve.

| Part | Technology | Folder |
|---|---|---|
| Backend API + WebSocket | Python, FastAPI, Uvicorn | `server.py`, `modules/` |
| Computer-vision models | MediaPipe Face Landmarker, YOLOv8, TensorFlow (MobileNetV2 Grad-CAM) | `modules/`, `assets/models/` |
| Web app | Next.js 15, React 19, TypeScript, Tailwind CSS | `web/` |
| Mobile app (Android / iOS) | Expo SDK 58, React Native, Expo Router | `mobile/` |

---

## Features

### Analysis
- **Photo analysis** — take a selfie or upload any picture (JPG, PNG, WEBP, iPhone HEIC). Every picture is analyzed; if no clear face is found, the result comes with a note instead of being rejected.
- **Live tracking** — the camera streams frames to the backend over a WebSocket and the score, gaze, head pose and fatigue update in real time.
- **MediaPipe 478-point face mesh** — head pose (yaw / pitch / roll), iris gaze direction, eye openness (EAR), mouth (MAR), blinks, yawns and expressions.
- **YOLOv8 distraction check** — detects phones, other people and distracting objects.
- **TensorFlow Grad-CAM** — shows which parts of the face the neural network focused on, plus a face-clarity score.

### Reports and AI improvement plan
- Session summary, attention vs. fatigue trend, time in each state, and a history of every analysis.
- **AI Improvement Plan** — a focus grade (A–E), your strengths, and a list of improvements in order of impact. Each one says what was found, exactly what to do, and the goal to reach. It also lists what you need for the best results (lighting, camera position, quiet workspace…) and goals for the next session.
- Downloads: JSON (including the AI plan), CSV, and a PDF report from the mobile app.

### Design
- "Midnight aurora" theme: deep indigo gradient background with slowly moving colour glows (not flat black), frosted-glass cards and gradient buttons.
- Animations and transitions on both apps: page / tab transitions, cards fading in one after another, press feedback, pulsing status dots, a scanning line while a photo is analyzed, animated grade ring.

### Camera access that just works
- The backend also serves the web app over **HTTPS on port 8443**, because browsers only allow the camera on `https://` or `localhost`. Opening `http://<computer-IP>:8000` in a browser redirects there automatically.
- Clear instructions when camera permission is blocked (per browser), plus a **"Use device camera"** fallback.
- The mobile app asks for camera and photo permissions and offers **Open Settings** if they were denied before.

---

## How it works (workflow)

```
 ┌──────────────┐   photo (HTTP POST)     ┌───────────────────────────────┐
 │  Web app     │ ──────────────────────▶ │  FastAPI backend  (server.py) │
 │  (browser)   │   live frames (WSS)     │                               │
 └──────────────┘ ◀────────────────────── │  1. Decode + EXIF/HEIC fix    │
                     telemetry JSON       │  2. Preprocess (resize/CLAHE) │
 ┌──────────────┐   photo (HTTP POST)     │  3. MediaPipe face mesh       │
 │  Mobile app  │ ──────────────────────▶ │  4. Gaze + head pose + EAR    │
 │  (Expo)      │   live frames (WS)      │  5. YOLOv8 + TF Grad-CAM      │
 └──────────────┘ ◀────────────────────── │  6. Attention engine → score  │
                                          │  7. Overlay image + tips      │
                                          │  8. Session log → AI plan     │
                                          └───────────────────────────────┘
```

1. **Capture** — the user takes or uploads a photo, or starts live tracking.
2. **Send** — photos go to `POST /api/analyze/photo`; live frames go over the `/ws/attention` WebSocket.
3. **Analyze** — the backend runs the pipeline above and returns the score, state (focused / distracted / drowsy…), signals, coaching tips and an annotated image.
4. **Show** — the app shows the score gauge, 3D head pose, signals, Grad-CAM and YOLO results.
5. **Log** — every reading is added to the session log.
6. **Report** — `GET /api/report/insights` turns the session log into the AI improvement plan; the Reports page / tab shows it and includes it in the downloads.

---

## Requirements

- **Windows, macOS or Linux** with **Python 3.10–3.12** (developed on 3.12)
- **Node.js 20+** and npm
- For the mobile app: a phone with **Expo Go** (Play Store / App Store) on the **same Wi-Fi** as the computer
- A webcam (laptop) or phone camera

---

## Setup (first time only)

```powershell
# 1. Get the code
git clone https://github.com/MuhammadSaleem1122344/Attention-AI-Pro.git
cd Attention-AI-Pro

# 2. Python backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 3. Web app (build once; the backend serves the built files)
cd web
npm install
npm run build
cd ..

# 4. Mobile app
cd mobile
npm install
cd ..
```

On macOS / Linux use `.venv/bin/python` instead of `.\.venv\Scripts\python.exe`.

**Windows Firewall (once, so phones can connect):** open Command Prompt **as Administrator** and run:

```cmd
netsh advfirewall firewall add rule name="AttentionAI 8000" dir=in action=allow protocol=TCP localport=8000
netsh advfirewall firewall add rule name="AttentionAI 8443" dir=in action=allow protocol=TCP localport=8443
```

---

## Running the project

### 1. Backend (always first)

**Command Prompt (cmd):**
```cmd
cd /d "path\to\Attention-AI-Pro"
.venv\Scripts\python.exe server.py
```

**PowerShell:**
```powershell
cd "path\to\Attention-AI-Pro"
.\.venv\Scripts\python.exe server.py
```

When it is ready it prints the addresses to use, for example:

```
  AttentionAI Pro backend   http://127.0.0.1:8000  (this computer)
  Mobile app address  ->    http://192.168.100.18:8000
  Web app + camera    ->    https://192.168.100.18:8443
```

You do **not** need to set `HOST`. If you do, use only an IP address (e.g. `0.0.0.0`), never `IP:port`.

### 2. Web app

The backend already serves the built web app — just open it:

| Where | Address |
|---|---|
| On the same computer | `http://localhost:8000` |
| Phone / another computer (with camera) | `https://<computer-IP>:8443` → on the certificate warning tap **Advanced → Proceed** |

**Developing the web app with hot reload** (optional, second terminal):
```powershell
cd web
npm run dev
```
Then open `http://localhost:3000`. After changes, run `npm run build` so the backend serves the new version.

### 3. Mobile app (second terminal)

```powershell
cd mobile
npx expo start -c
```

1. Scan the QR code — Android: inside **Expo Go**; iPhone: with the Camera app.
2. In the app open **Settings** and set the backend address printed by the server, e.g. `http://192.168.100.18:8000`.
3. Allow camera and photo access when asked.

Other options: press `a` for an Android emulator, `w` for the browser, or use `npx expo start -c --tunnel` if the QR code does not connect.

### Quick reference

| Terminal 1 — backend | Terminal 2 — mobile app |
|---|---|
| `.venv\Scripts\python.exe server.py` | `cd mobile` → `npx expo start -c` |

### Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -q          # backend (33 tests)
cd web;    npx tsc --noEmit                      # web type check
cd mobile; npx tsc --noEmit; npx expo lint       # mobile type check + lint
```

---

## API

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Backend status, available engines and session summary |
| `POST` | `/api/analyze/photo` | Analyze an uploaded picture (`multipart/form-data`, field `file`, plus optional engine/overlay flags). Send `strict_user_guard=true` to reject pictures without a clear face (HTTP 422). |
| `WS` | `/ws/attention` | Live stream. Send `{"type":"config","config":{…}}` and `{"type":"frame","image":"data:image/jpeg;base64,…"}`; receive `{"type":"telemetry",…}` |
| `GET` | `/api/report/insights` | AI improvement plan (grade, strengths, recommendations, requirements, goals) |
| `GET` | `/api/report/json` | Full session report with the AI plan |
| `GET` | `/api/report/csv` | Session readings as CSV |
| `GET` | `/api/session/summary` | Summary and the last 50 readings |
| `POST` | `/api/session/reset` | Clear the session |

Environment variables (all optional): `HOST` (default `0.0.0.0`), `PORT` (default `8000`), `HTTPS` (`0` turns HTTPS off), `HTTPS_PORT` (default `8443`).

---

## Project structure

```
Attention-AI-Pro/
├── server.py                 FastAPI app: REST, WebSocket, HTTPS, serves web/out
├── app.py                    Original Streamlit prototype
├── config.py                 Paths and preprocessing settings
├── requirements.txt
├── modules/
│   ├── input_handler.py      Image decoding (EXIF rotation, HEIC)
│   ├── preprocessor.py       Resize + CLAHE contrast
│   ├── face_analyzer.py      MediaPipe face mesh + blendshapes
│   ├── gaze_pose_estimator.py Head pose, iris gaze, EAR / MAR
│   ├── expression_saliency.py Expressions and landmark saliency
│   ├── yolo_detector.py      YOLOv8 phones / people / distractors
│   ├── tf_attention_net.py   TensorFlow MobileNetV2 + Grad-CAM
│   ├── attention_engine.py   Combines signals into the attention score
│   ├── user_guard.py         Face quality check and coaching tips
│   ├── visualizer.py         Overlay / heatmap rendering
│   ├── reporter.py           Session log, summary, JSON / CSV
│   └── insights.py           AI improvement plan
├── assets/models/            YOLOv8 + MediaPipe model files
├── tests/                    pytest suite
├── web/                      Next.js web app (src/app, src/components, src/lib)
└── mobile/                   Expo mobile app (src/app = screens, src/components, src/lib)
```

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `getaddrinfo failed` when starting the server | `HOST` contains a port or a wrong IP. Remove it (`set HOST=`) or use `0.0.0.0`. |
| `The filename, directory name, or volume label syntax is incorrect` | You typed a PowerShell command (`$env:…`) in Command Prompt. Use the cmd version above. |
| Server starts on **8001** instead of 8000 | Another backend is still running. Close it (Ctrl + C in its window) and start again. |
| Phone says "backend not reachable" | Same Wi-Fi? Firewall rules added? Address in Settings matches the one the server printed? Test by opening `http://<IP>:8000/api/health` in the phone's browser. |
| Web: "This browser blocks the camera on plain http:// pages" | Open `https://<IP>:8443` (or `http://localhost:8000` on the same computer). |
| Web: "Camera permission was denied" | Click the lock icon left of the address → Site settings → Camera → **Allow**, then reload. In Chrome you can also open `chrome://settings/content/camera` and remove the site from "Blocked". |
| Camera busy | Close other apps using the camera (Zoom, Teams, another tab, the mobile app on the same device). |
| Mobile camera denied earlier | The app shows **Open Settings** — allow Camera for Expo Go / the app there. |
| Laptop IP changed | Run `ipconfig`, find **IPv4 Address**, and update the address in the mobile app Settings. |

---

## Notes

- All processing happens on your own computer; nothing is sent to external services.
- The HTTPS certificate is self-signed and created on first start in `certs/` (ignored by git). That is why the browser shows a one-time warning.
- Scores are estimates from computer-vision models, not a medical assessment.
