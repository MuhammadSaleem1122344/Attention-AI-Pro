export interface GazePoseData {
  yaw: number;
  pitch: number;
  roll: number;
  gaze_x: number;
  gaze_y: number;
  gaze_direction: string;
  avg_ear: number;
  mar: number;
  is_blinking: boolean;
  is_yawning: boolean;
}

export interface ExpressionData {
  dominant: string;
  engagement_score: number;
  scores: Record<string, number>;
  region_attention_share: Record<string, number>;
}

export interface TFAttentionData {
  deep_engagement_score: number;
  face_clarity_score: number;
  upper_face_focus_ratio: number;
  summary_note: string;
}

export interface YoloDetectedObject {
  label: string;
  confidence: number;
  bbox: [number, number, number, number];
  category: "person" | "distractor" | "context";
}

export interface YoloSceneData {
  people_count: number;
  phone_detected: boolean;
  phone_near_face: boolean;
  multi_person_present: boolean;
  distractor_labels: string[];
  context_labels: string[];
  distraction_penalty: number;
  notes: string[];
  objects: YoloDetectedObject[];
}

export interface ImageQualityData {
  sharpness_score: number;
  brightness_score: number;
  mean_luminance: number;
  laplacian_variance: number;
  quality_label: string;
}

export interface SessionSummary {
  total_frames: number;
  faces_detected: number;
  avg_attention_score: number;
  avg_fatigue_index: number;
  min_attention_score: number;
  max_attention_score: number;
  drowsy_alerts: number;
  phone_alerts: number;
  total_blinks: number;
  state_distribution: Record<string, number>;
}

export interface AttentionTelemetry {
  type?: string;
  allowed: boolean;
  /** Set when the photo was analyzed although no clear face was found. */
  guard_note?: string | null;
  error?: string;
  mode: "photo" | "video";
  source: string;
  face_detected: boolean;
  face_count: number;
  attention_score: number;
  raw_score: number;
  state_label: string;
  focus_persona: string;
  fatigue_index: number;
  stability_score: number;
  posture_distance: string;
  blink_count: number;
  drowsy_alert: boolean;
  component_scores: Record<string, number>;
  reasons: string[];
  coaching_tips: string[];
  quality: ImageQualityData;
  gaze_pose: GazePoseData | null;
  expression: ExpressionData | null;
  tf_attention: TFAttentionData | null;
  yolo_scene: YoloSceneData | null;
  original_image?: string | null;
  annotated_image: string;
  gradcam_image?: string | null;
  saliency_image?: string | null;
  summary: SessionSummary;
  latency_ms: number;
}

export interface StudioConfig {
  use_yolo: boolean;
  use_tf: boolean;
  use_clahe: boolean;
  heavy_interval: number;
  show_heatmap: boolean;
  heatmap_mode: "hybrid" | "gradcam" | "saliency";
  heatmap_alpha: number;
  show_yolo_boxes: boolean;
  show_landmarks: boolean;
  show_gaze: boolean;
  show_pose: boolean;
  show_bbox: boolean;
  show_hud: boolean;
  audio_alert: boolean;
}

export interface HealthResponse {
  status: string;
  engines: {
    mediapipe: boolean;
    yolov8: boolean;
    tensorflow_gradcam: boolean;
    websocket: boolean;
    user_only_guard: boolean;
  };
  summary: SessionSummary;
}

export interface HistoryRow {
  idx: number;
  mode: string;
  source: string;
  score: number;
  state: string;
  persona: string;
  fatigue: number;
  gaze: string;
  latency_ms: number;
}

export interface TimelinePoint {
  attention: number;
  fatigue: number;
  t: number;
}

export interface Recommendation {
  area: string;
  priority: "high" | "medium" | "low";
  finding: string;
  action: string;
  target: string;
}

/** AI improvement plan from GET /api/report/insights. */
export interface ImprovementPlan {
  ready: boolean;
  grade: string | null;
  focus_score: number | null;
  headline: string;
  strengths: string[];
  recommendations: Recommendation[];
  requirements: { item: string; detail: string }[];
  next_goals: string[];
}
