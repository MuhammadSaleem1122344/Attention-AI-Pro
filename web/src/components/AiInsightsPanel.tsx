"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Lightbulb,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import { useStudio } from "@/context/StudioContext";
import { apiUrl } from "@/lib/backend";
import { ShareWhatsApp, siteUrl } from "@/components/ShareWhatsApp";

export interface Recommendation {
  area: string;
  priority: "high" | "medium" | "low";
  finding: string;
  action: string;
  target: string;
}

export interface ImprovementPlan {
  ready: boolean;
  grade: string | null;
  focus_score: number | null;
  headline: string;
  strengths: string[];
  recommendations: Recommendation[];
  requirements: { item: string; detail: string }[];
  next_goals: string[];
  metrics: Record<string, number | null>;
}

const PRIORITY_STYLE: Record<Recommendation["priority"], string> = {
  high: "border-rose-500/40 bg-rose-500/10 text-rose-600",
  medium: "border-amber-500/40 bg-amber-500/10 text-amber-600",
  low: "border-sky-500/40 bg-sky-500/10 text-sky-600",
};

const GRADE_COLOR: Record<string, string> = {
  A: "#10b981",
  B: "#0ea5e9",
  C: "#f59e0b",
  D: "#f97316",
  E: "#f43f5e",
};

function GradeRing({ grade, score }: { grade: string; score: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const color = GRADE_COLOR[grade] ?? "#5b4bf5";
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgba(30,36,64,0.08)" strokeWidth="9" />
        <circle
          cx="55"
          cy="55"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, score)) / 100)}
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-bold leading-none" style={{ color }}>
          {grade}
        </span>
        <span className="mt-1 text-xs font-medium tabular-nums text-ink-400">{score.toFixed(0)}/100</span>
      </div>
    </div>
  );
}

export function AiInsightsPanel() {
  const { backendUrl, summary } = useStudio();
  const [plan, setPlan] = useState<ImprovementPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(backendUrl, "/api/report/insights"));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPlan(await res.json());
    } catch (err) {
      setError(`Could not load the AI plan from the backend (${(err as Error).message}).`);
    } finally {
      setLoading(false);
    }
  }, [backendUrl]);

  // Refresh whenever the session gets new readings.
  const frames = summary?.total_frames ?? 0;
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load, frames]);

  return (
    <section className="panel overflow-hidden p-5 sm:p-6">

      <div className="relative mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#5b4bf5] to-[#0ea5e9] text-white shadow-glow">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink-50">AI Improvement Plan</h2>
            <p className="text-xs text-ink-400">
              Generated from your gaze, head pose, fatigue, phone and lighting signals
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {plan?.ready && plan.grade && plan.focus_score !== null && (
            <ShareWhatsApp
              label="Share grade"
              text={`🎯 My AttentionAI Pro focus grade: ${plan.grade} (${Math.round(plan.focus_score)}%)\n${plan.headline}\n\nCheck your own focus: ${siteUrl()}`}
            />
          )}
          <button type="button" onClick={load} disabled={loading} className="btn btn-secondary btn-sm">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </button>
        </div>
      </div>

      {error && <p className="relative mb-4 text-sm text-rose-600">{error}</p>}

      {!plan && loading && (
        <div className="relative h-40 animate-shimmer rounded-xl bg-[linear-gradient(90deg,rgba(30,36,64,0.04),rgba(30,36,64,0.09),rgba(30,36,64,0.04))] bg-[length:200%_100%]" />
      )}

      {plan && (
        <div className="relative flex flex-col gap-6">
          {/* Grade + headline */}
          <div className="flex flex-col items-center gap-5 rounded-2xl border border-ink-700 bg-ink-950/40 p-5 sm:flex-row sm:items-center">
            {plan.ready && plan.grade && plan.focus_score !== null ? (
              <GradeRing grade={plan.grade} score={plan.focus_score} />
            ) : (
              <div className="grid h-32 w-32 shrink-0 place-items-center rounded-full border border-dashed border-ink-600 text-ink-500">
                <Lightbulb className="h-8 w-8" />
              </div>
            )}
            <div className="min-w-0 text-center sm:text-left">
              <div className="text-xs font-semibold uppercase tracking-widest text-accent-cyan">Overall focus grade</div>
              <p className="mt-1 text-lg font-semibold leading-snug text-ink-50">{plan.headline}</p>
              {plan.strengths.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                  {plan.strengths.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-600"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {s}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recommendations */}
          {plan.recommendations.length > 0 && (
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-100">
                <Lightbulb className="h-4 w-4 text-amber-600" /> What to improve, in order of impact
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {plan.recommendations.map((r, i) => (
                  <article
                    key={r.area}
                    className="group animate-fade-up rounded-xl border border-ink-700 bg-ink-850 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/40"
                    style={{ animationDelay: `${i * 70}ms` }}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink-50">
                        {i + 1}. {r.area}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${PRIORITY_STYLE[r.priority]}`}>
                        {r.priority}
                      </span>
                    </div>
                    <p className="text-sm text-ink-400">{r.finding}</p>
                    <p className="mt-2 text-sm text-ink-100">
                      <span className="font-semibold text-accent">Do this: </span>
                      {r.action}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-600">
                      <Target className="h-3.5 w-3.5" /> Goal: {r.target}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
            {/* Requirements */}
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-100">
                <ClipboardList className="h-4 w-4 text-accent-cyan" /> What you need for the best results
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {plan.requirements.map((q) => (
                  <div key={q.item} className="rounded-xl border border-ink-700 bg-ink-950/40 p-3">
                    <div className="text-sm font-semibold text-ink-100">{q.item}</div>
                    <div className="mt-0.5 text-xs leading-relaxed text-ink-400">{q.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Goals */}
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-100">
                <Target className="h-4 w-4 text-accent-pink" /> Goals for your next session
              </h3>
              {plan.next_goals.length ? (
                <ol className="flex flex-col gap-2">
                  {plan.next_goals.map((g, i) => (
                    <li key={g} className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-950/40 p-3 text-sm text-ink-200">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ec4899] to-[#5b4bf5] text-xs font-bold text-white">
                        {i + 1}
                      </span>
                      {g}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-ink-500">Analyze a photo or run a live session first.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
