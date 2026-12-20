import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type {
  AttentionTelemetry,
  HistoryRow,
  ImprovementPlan,
  SessionSummary,
  TimelinePoint,
} from "@/lib/types";

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const pct = (v: number | undefined | null) => (v == null ? "—" : `${Number(v).toFixed(1)}%`);

function scoreHex(score: number) {
  if (score >= 75) return "#15803d";
  if (score >= 50) return "#a16207";
  if (score >= 30) return "#c2410c";
  return "#b91c1c";
}

function trendSvg(points: TimelinePoint[]): string {
  const slice = points.slice(-80);
  const W = 680;
  const H = 200;
  const L = 34;
  const T = 10;
  const pw = W - L - 10;
  const ph = H - T - 20;
  const y = (v: number) => T + ph - (Math.max(0, Math.min(100, v)) / 100) * ph;
  const x = (i: number) => L + (i / Math.max(1, slice.length - 1)) * pw;
  const grid = [0, 25, 50, 75, 100]
    .map(
      (p) =>
        `<line x1="${L}" x2="${W - 10}" y1="${y(p)}" y2="${y(p)}" stroke="#e5e7eb"/>` +
        `<text x="${L - 6}" y="${y(p) + 4}" font-size="10" fill="#6b7280" text-anchor="end">${p}</text>`
    )
    .join("");
  if (slice.length < 2) {
    return `<svg viewBox="0 0 ${W} ${H}" width="100%">${grid}<text x="${W / 2}" y="${H / 2}" font-size="12" fill="#6b7280" text-anchor="middle">Not enough data for a trend</text></svg>`;
  }
  const line = (k: "attention" | "fatigue") =>
    slice.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${grid}
    <polyline points="${line("fatigue")}" fill="none" stroke="#ea580c" stroke-width="2"/>
    <polyline points="${line("attention")}" fill="none" stroke="#2563eb" stroke-width="2"/>
  </svg>`;
}

function bars(data: Record<string, number> | undefined | null, color: string): string {
  if (!data || Object.keys(data).length === 0) return `<p class="muted">No data.</p>`;
  return Object.entries(data)
    .map(([k, raw]) => {
      const v = Math.max(0, Math.min(100, Number(raw) || 0));
      return `<div class="bar"><div class="bar-head"><span>${esc(k)}</span><b>${v.toFixed(1)}%</b></div>
        <div class="track"><div class="fill" style="width:${v}%;background:${color}"></div></div></div>`;
    })
    .join("");
}

function list(items?: string[]) {
  if (!items || items.length === 0) return `<p class="muted">None.</p>`;
  return `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
}

export interface ReportInput {
  userName?: string;
  summary: SessionSummary | null;
  timeline: TimelinePoint[];
  history: HistoryRow[];
  photo: AttentionTelemetry | null;
  live: AttentionTelemetry | null;
  includeImages: boolean;
  plan?: ImprovementPlan | null;
}

const PRIO_HEX = { high: "#dc2626", medium: "#d97706", low: "#0891b2" } as const;

function planHtml(p: ImprovementPlan | null | undefined): string {
  if (!p) return "";
  const grade =
    p.ready && p.grade
      ? `<div style="display:flex;align-items:center;gap:16px;margin-bottom:10px">
           <div style="width:64px;height:64px;border-radius:32px;background:linear-gradient(135deg,#7c5cff,#22d3ee);color:#fff;font-size:30px;font-weight:800;display:flex;align-items:center;justify-content:center">${esc(p.grade)}</div>
           <div><div class="muted">Focus score ${p.focus_score?.toFixed(0) ?? "—"}/100</div><b>${esc(p.headline)}</b></div>
         </div>`
      : `<p><b>${esc(p.headline)}</b></p>`;
  const strengths = p.strengths.length ? `<h3>Strengths</h3>${list(p.strengths)}` : "";
  const recs = p.recommendations.length
    ? `<h3>What to improve (in order of impact)</h3><table><thead><tr><th>#</th><th>Area</th><th>Priority</th><th>Finding</th><th>What to do</th><th>Goal</th></tr></thead><tbody>${p.recommendations
        .map(
          (r, i) =>
            `<tr><td>${i + 1}</td><td><b>${esc(r.area)}</b></td><td style="color:${PRIO_HEX[r.priority]};font-weight:700;text-transform:uppercase">${esc(r.priority)}</td><td>${esc(r.finding)}</td><td>${esc(r.action)}</td><td>${esc(r.target)}</td></tr>`
        )
        .join("")}</tbody></table>`
    : "";
  const req = `<h3>What you need for the best results</h3>${list(p.requirements.map((q) => `${q.item}: ${q.detail}`))}`;
  const goals = p.next_goals.length ? `<h3>Goals for the next session</h3>${list(p.next_goals)}` : "";
  return `<h2>AI improvement plan</h2>${grade}${strengths}${recs}${req}${goals}`;
}

export function buildReportHtml(r: ReportInput): string {
  const now = new Date();
  const s = r.summary;
  const latest = r.live || r.photo;
  const photo = r.photo;

  const stats = [
    ["Frames / photos", s?.total_frames ?? 0],
    ["Faces detected", s?.faces_detected ?? 0],
    ["Average attention", pct(s?.avg_attention_score)],
    ["Lowest / highest", s ? `${pct(s.min_attention_score)} / ${pct(s.max_attention_score)}` : "—"],
    ["Average fatigue", pct(s?.avg_fatigue_index)],
    ["Blinks", s?.total_blinks ?? 0],
    ["Drowsiness alerts", s?.drowsy_alerts ?? 0],
    ["Phone alerts", s?.phone_alerts ?? 0],
  ]
    .map(([k, v]) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`)
    .join("");

  const dist = s?.state_distribution ?? {};
  const distTotal = Object.values(dist).reduce((a, b) => a + b, 0) || 1;
  const distRows = Object.entries(dist)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([state, n]) =>
        `<tr><td>${esc(state)}</td><td class="r">${n}</td><td class="r">${((n / distTotal) * 100).toFixed(0)}%</td></tr>`
    )
    .join("");

  const historyRows = r.history
    .slice(0, 30)
    .map(
      (h) => `<tr>
        <td>${h.idx}</td><td>${esc(h.mode)}</td><td>${esc(h.state)}</td><td>${esc(h.persona)}</td>
        <td class="r" style="color:${scoreHex(h.score)}"><b>${h.score.toFixed(1)}%</b></td>
        <td class="r">${h.fatigue.toFixed(1)}%</td><td>${esc(h.gaze)}</td><td class="r">${h.latency_ms} ms</td>
      </tr>`
    )
    .join("");

  const photoSection = photo
    ? `<section class="page-break">
        <h2>Latest photo analysis</h2>
        <p class="muted">${esc(photo.source)} · ${esc(photo.state_label)} · ${esc(photo.focus_persona)}</p>
        <div class="grid2">
          <div class="stat"><div class="k">Attention</div><div class="v" style="color:${scoreHex(photo.attention_score)}">${pct(photo.attention_score)}</div></div>
          <div class="stat"><div class="k">Fatigue</div><div class="v">${pct(photo.fatigue_index)}</div></div>
          <div class="stat"><div class="k">Head pose (yaw / pitch / roll)</div><div class="v">${
            photo.gaze_pose ? `${photo.gaze_pose.yaw}° / ${photo.gaze_pose.pitch}° / ${photo.gaze_pose.roll}°` : "—"
          }</div></div>
          <div class="stat"><div class="k">Gaze</div><div class="v">${esc(photo.gaze_pose?.gaze_direction ?? "—")}</div></div>
        </div>
        ${
          r.includeImages
            ? `<div class="images">
                <figure><img src="${photo.annotated_image}"/><figcaption>Analysis overlay</figcaption></figure>
                ${photo.gradcam_image ? `<figure><img src="${photo.gradcam_image}"/><figcaption>Grad-CAM</figcaption></figure>` : ""}
              </div>`
            : ""
        }
        <div class="grid2">
          <div><h3>Signal contributions</h3>${bars(photo.component_scores, "#2563eb")}</div>
          <div><h3>Expression${photo.expression ? ` — ${esc(photo.expression.dominant)}` : ""}</h3>${bars(photo.expression?.scores, "#16a34a")}</div>
        </div>
        <div class="grid2">
          <div><h3>Reasons</h3>${list(photo.reasons)}</div>
          <div><h3>Coaching tips</h3>${list(photo.coaching_tips)}</div>
        </div>
      </section>`
    : "";

  const tips = latest?.coaching_tips?.length ? latest.coaching_tips : [];

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <style>
    @page { margin: 28px; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #111827; font-size: 12px; margin: 0; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111827; padding-bottom: 10px; margin-bottom: 18px; }
    h1 { font-size: 22px; margin: 0; letter-spacing: -0.3px; }
    h2 { font-size: 15px; margin: 22px 0 8px; }
    h3 { font-size: 12px; margin: 14px 0 6px; color: #374151; text-transform: uppercase; letter-spacing: .5px; }
    .muted { color: #6b7280; }
    .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .stat { border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px 10px; }
    .stat .k { color: #6b7280; font-size: 10px; }
    .stat .v { font-size: 16px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { padding: 5px 6px; border-bottom: 1px solid #e5e7eb; text-align: left; font-size: 11px; }
    th { color: #6b7280; font-weight: 600; }
    .r { text-align: right; }
    .legend span { display: inline-flex; align-items: center; gap: 6px; margin-right: 14px; font-size: 11px; color: #374151; }
    .legend i { width: 14px; height: 3px; display: inline-block; }
    .bar { margin-bottom: 6px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 11px; }
    .track { height: 5px; background: #f3f4f6; border-radius: 3px; overflow: hidden; margin-top: 2px; }
    .fill { height: 100%; }
    ul { margin: 0; padding-left: 16px; } li { margin-bottom: 3px; }
    .images { display: flex; gap: 10px; margin: 10px 0; }
    figure { margin: 0; flex: 1; } figure img { width: 100%; border-radius: 6px; } figcaption { font-size: 10px; color: #6b7280; margin-top: 3px; }
    .page-break { page-break-before: always; }
    footer { margin-top: 24px; color: #9ca3af; font-size: 10px; border-top: 1px solid #e5e7eb; padding-top: 8px; }
  </style></head><body>
  <header>
    <div>
      <h1>Attention session report</h1>
      <div class="muted">${r.userName ? `${esc(r.userName)} · ` : ""}AttentionAI Pro</div>
    </div>
    <div class="muted" style="text-align:right">${esc(now.toLocaleDateString())}<br/>${esc(now.toLocaleTimeString())}</div>
  </header>

  ${planHtml(r.plan)}
  <h2>Summary</h2>
  <div class="stats">${stats}</div>

  <h2>Attention and fatigue trend</h2>
  <div class="legend"><span><i style="background:#2563eb"></i>Attention</span><span><i style="background:#ea580c"></i>Fatigue</span></div>
  ${trendSvg(r.timeline)}

  ${
    distRows
      ? `<h2>Time in each state</h2><table><thead><tr><th>State</th><th class="r">Frames</th><th class="r">Share</th></tr></thead><tbody>${distRows}</tbody></table>`
      : ""
  }

  ${tips.length ? `<h2>Recommendations</h2>${list(tips)}` : ""}

  <h2>Recent analyses</h2>
  ${
    historyRows
      ? `<table><thead><tr><th>#</th><th>Mode</th><th>State</th><th>Persona</th><th class="r">Score</th><th class="r">Fatigue</th><th>Gaze</th><th class="r">Latency</th></tr></thead><tbody>${historyRows}</tbody></table>`
      : `<p class="muted">No analyses recorded in this session.</p>`
  }

  ${photoSection}

  <footer>Generated by AttentionAI Pro on ${esc(now.toLocaleString())}. Scores are estimates from computer-vision models and are not a medical assessment.</footer>
  </body></html>`;
}

export async function exportReportPdf(input: ReportInput): Promise<{ uri: string; shared: boolean }> {
  const html = buildReportHtml(input);
  const { uri } = await Print.printToFileAsync({ html, width: 612, height: 792 });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: "Share attention report",
    });
  }
  return { uri, shared: canShare };
}

export async function previewReport(input: ReportInput): Promise<void> {
  await Print.printAsync({ html: buildReportHtml(input) });
}
