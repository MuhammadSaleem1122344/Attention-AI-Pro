"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Brain,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  Flame,
  Gauge,
  Image as ImageIcon,
  Layers,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Upload,
  Video,
  Zap,
} from "lucide-react";
import { HeadPose3DWidget } from "@/components/HeadPose3DWidget";
import { KpiStrip } from "@/components/KpiStrip";
import { Badge, IconTile, type GradientName } from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { useCountUp } from "@/lib/motion";
import { scoreHex } from "@/lib/score";
import { ShareWhatsApp, siteUrl } from "@/components/ShareWhatsApp";

function HeroStat({ label, value, suffix = "", decimals = 0 }: { label: string; value: number; suffix?: string; decimals?: number }) {
  const v = useCountUp(value, 1000);
  return (
    <div className="min-w-0">
      <div className="font-[family-name:var(--font-display)] text-2xl font-extrabold tabular-nums text-ink-50 sm:text-3xl">
        {v.toFixed(decimals)}
        <span className="text-gradient">{suffix}</span>
      </div>
      <div className="mt-0.5 text-xs font-medium text-ink-400">{label}</div>
    </div>
  );
}

/** Animated product preview: face frame, scan line and floating live metrics. */
function ScanPreview() {
  const { latestTelemetry: t } = useStudio();
  const score = t?.face_detected ? t.attention_score : 86;
  const shown = useCountUp(score, 1200);
  const color = scoreHex(score);

  const chips = [
    { icon: Eye, label: "Gaze", value: t?.gaze_pose?.gaze_direction ?? "Center", cls: "-left-3 top-10 sm:-left-8", delay: "0s" },
    { icon: Activity, label: "Fatigue", value: t ? `${t.fatigue_index.toFixed(0)}%` : "12%", cls: "-right-3 top-24 sm:-right-8", delay: "-2s" },
    { icon: CheckCircle2, label: "State", value: t?.state_label ?? "Focused", cls: "-right-3 bottom-28 sm:-right-8", delay: "-4s" },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[420px]">
      {/* Slowly rotating dashed orbit */}
      <div className="spin-slow absolute -inset-4 rounded-[2.5rem] border-2 border-dashed border-accent/15" aria-hidden />

      <div className="relative overflow-hidden rounded-[2rem] border border-ink-700 bg-gradient-to-br from-[#eef0ff] via-white to-[#e6f6fd] p-5 shadow-lift">
        <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-[#0b1028]">
          {/* Grid */}
          <div
            className="absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                "linear-gradient(rgba(148,163,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,255,0.12) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />
          {/* Face */}
          <div className="absolute inset-0 grid place-items-center">
            <ScanFace className="h-40 w-40 text-[#a5b4fc]" strokeWidth={0.8} />
          </div>
          {/* Corner brackets */}
          {["left-6 top-6 border-l-2 border-t-2 rounded-tl-xl", "right-6 top-6 border-r-2 border-t-2 rounded-tr-xl", "left-6 bottom-6 border-b-2 border-l-2 rounded-bl-xl", "right-6 bottom-6 border-b-2 border-r-2 rounded-br-xl"].map(
            (c) => (
              <span key={c} className={`absolute h-8 w-8 border-[#38bdf8] ${c}`} />
            )
          )}
          {/* Scan line */}
          <div className="absolute inset-x-6 h-16 animate-scan bg-gradient-to-b from-transparent via-[#38bdf8]/20 to-[#38bdf8]/60 [box-shadow:0_2px_0_0_#38bdf8]" />
          {/* Score */}
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-[#0b1028] to-transparent p-5 pt-16">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#a5b4fc]">Attention</div>
              <div className="font-[family-name:var(--font-display)] text-4xl font-extrabold tabular-nums text-white">
                {shown.toFixed(0)}
                <span className="text-xl text-white/60">%</span>
              </div>
            </div>
            <div className="h-2 w-28 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${score}%`, background: color }} />
            </div>
          </div>
        </div>
      </div>

      {chips.map((c) => (
        <div
          key={c.label}
          className={`float-slow absolute flex items-center gap-2.5 rounded-2xl border border-ink-700 bg-white px-3 py-2 shadow-lift ${c.cls}`}
          style={{ animationDelay: c.delay }}
        >
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent/10 text-accent">
            <c.icon className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">{c.label}</div>
            <div className="text-sm font-bold capitalize text-ink-50">{c.value}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

const WORKSPACES: {
  href: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: GradientName;
  tag: string;
  points: string[];
}[] = [
  {
    href: "/live",
    title: "Live camera tracking",
    desc: "Stream your camera and watch attention, gaze and fatigue update in real time, with alerts when you drift.",
    icon: Video,
    gradient: "aurora",
    tag: "Real-time",
    points: ["Front / back camera", "AI overlay on video", "Phone & drowsiness alerts"],
  },
  {
    href: "/photo",
    title: "Photo analysis",
    desc: "Take a selfie or upload any picture for a full report.",
    icon: ImageIcon,
    gradient: "pink",
    tag: "Any photo",
    points: ["Head pose", "Grad-CAM"],
  },
  {
    href: "/analytics",
    title: "Reports & AI plan",
    desc: "Your focus grade, a prioritized plan, trends and downloads.",
    icon: BarChart3,
    gradient: "green",
    tag: "AI coach",
    points: ["Grade A–E", "PDF / CSV"],
  },
];

const STEPS = [
  { icon: Upload, title: "Capture", text: "Take a photo or start the live camera." },
  { icon: Cpu, title: "Analyze", text: "MediaPipe, YOLOv8 and TensorFlow read your face and scene." },
  { icon: Gauge, title: "Score", text: "Signals combine into an attention score and state." },
  { icon: Sparkles, title: "Improve", text: "Get a graded AI plan with clear next steps." },
];

const ENGINES = [
  { name: "MediaPipe face mesh", detail: "478 landmarks, iris gaze, blinks, expressions", icon: Layers, gradient: "violet" as GradientName },
  { name: "YOLOv8", detail: "Phones, other people and distractions", icon: Eye, gradient: "cyan" as GradientName },
  { name: "TensorFlow Grad-CAM", detail: "Neural focus map and face clarity", icon: Flame, gradient: "amber" as GradientName },
  { name: "Attention engine", detail: "Weighted score, fatigue and focus persona", icon: Brain, gradient: "pink" as GradientName },
  { name: "Face quality check", detail: "Flags unclear faces, still analyzes every photo", icon: ShieldCheck, gradient: "green" as GradientName },
];

export default function OverviewPage() {
  const { backendConnected, latestTelemetry, summary } = useStudio();

  return (
    <div className="flex flex-col gap-10 sm:gap-14">
      {/* Hero */}
      <section className="relative grid grid-cols-1 items-center gap-12 pt-2 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <Badge tone={backendConnected ? "good" : "warn"} pulse>
            {backendConnected ? "All AI engines online" : "Connecting to the backend…"}
          </Badge>
          <h1 className="mt-6 text-[40px] font-extrabold leading-[1.05] tracking-tight text-ink-50 sm:text-6xl">
            Know your focus.
            <br />
            <span className="text-gradient">Improve it with AI.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-300">
            AttentionAI Pro reads attention, eye gaze, head pose, fatigue and distractions from a photo or your live
            camera — then gives you a graded plan to do better.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/live" className="btn btn-primary h-12 px-6 text-[15px]">
              <Camera className="h-4 w-4" /> Start live tracking <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/photo" className="btn btn-secondary h-12 px-6 text-[15px]">
              <ImageIcon className="h-4 w-4" /> Analyze a photo
            </Link>
          </div>
          <div className="mt-4">
            <ShareWhatsApp
              label="Invite friends on WhatsApp"
              text={`🎯 Check how focused you are with AttentionAI Pro — free AI attention, gaze and fatigue analysis from a selfie or live camera. Your pictures are never saved.\n\n${siteUrl()}`}
            />
          </div>

          <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-ink-700 pt-6">
            <HeroStat label="Analyses this session" value={summary?.total_frames ?? 0} />
            <HeroStat label="Avg. attention" value={summary?.avg_attention_score ?? 0} suffix="%" decimals={1} />
            <HeroStat label="Avg. fatigue" value={summary?.avg_fatigue_index ?? 0} suffix="%" decimals={1} />
          </div>
        </div>

        <ScanPreview />
      </section>

      {/* Tech strip */}
      <section className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-2xl border border-ink-700 bg-white px-6 py-4 text-sm font-semibold text-ink-400 shadow-card">
        {["MediaPipe", "YOLOv8", "TensorFlow", "FastAPI", "WebSocket", "Next.js"].map((n) => (
          <span key={n} className="inline-flex items-center gap-2 transition-colors hover:text-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-accent/60" /> {n}
          </span>
        ))}
      </section>

      {/* Latest reading */}
      <section className="flex flex-col gap-4">
        <SectionTitle eyebrow="Live data" title="Latest reading" text="Updates after every photo or live frame" />
        <KpiStrip data={latestTelemetry} />
      </section>

      {/* Workspaces: bento grid */}
      <section className="flex flex-col gap-4">
        <SectionTitle eyebrow="Workspaces" title="Everything you need to focus better" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2">
          {WORKSPACES.map((w, i) => {
            const big = i === 0;
            return (
              <Link
                key={w.href}
                href={w.href}
                className={`panel group flex animate-fade-up flex-col justify-between overflow-hidden p-6 hover:-translate-y-1.5 hover:border-accent/40 ${
                  big ? "md:col-span-2 lg:row-span-2 lg:p-8" : ""
                }`}
                style={{ animationDelay: `${i * 80}ms` }}
              >
                {big && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(500px_260px_at_100%_0%,rgba(91,75,245,0.10),transparent_70%)]"
                  />
                )}
                <div className="relative">
                  <div className="mb-5 flex items-center justify-between">
                    <IconTile
                      icon={w.icon}
                      gradient={w.gradient}
                      size="lg"
                      className="transition-transform duration-500 group-hover:rotate-6 group-hover:scale-110"
                    />
                    <span className="rounded-full border border-ink-700 bg-ink-850 px-2.5 py-1 text-[11px] font-semibold text-ink-300">
                      {w.tag}
                    </span>
                  </div>
                  <h3 className={`font-bold text-ink-50 ${big ? "text-2xl sm:text-3xl" : "text-lg"}`}>{w.title}</h3>
                  <p className={`mt-2 leading-relaxed text-ink-400 ${big ? "max-w-md text-[15px]" : "text-sm"}`}>{w.desc}</p>
                  <ul className={`mt-4 flex flex-wrap gap-2 ${big ? "" : "text-xs"}`}>
                    {w.points.map((p) => (
                      <li
                        key={p}
                        className="inline-flex items-center gap-1.5 rounded-full bg-accent/[0.07] px-2.5 py-1 text-xs font-semibold text-accent"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> {p}
                      </li>
                    ))}
                  </ul>
                </div>
                {big && (
                  <div className="relative mt-6 hidden max-w-sm sm:block">
                    <HeadPose3DWidget
                      gazePose={latestTelemetry?.gaze_pose ?? null}
                      attentionScore={latestTelemetry?.attention_score ?? 0}
                    />
                  </div>
                )}
                <div className="relative mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-accent transition-transform duration-300 group-hover:translate-x-1.5">
                  Open <ArrowRight className="h-4 w-4" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section className="panel p-6 sm:p-10">
        <SectionTitle center eyebrow="How it works" title="From camera to clear next steps" />
        <ol className="relative mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="pointer-events-none absolute left-[12%] right-[12%] top-6 hidden h-0.5 rounded bg-gradient-to-r from-[#5b4bf5]/0 via-[#5b4bf5]/40 to-[#0ea5e9]/0 lg:block" />
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="group relative flex animate-fade-up flex-col items-center text-center"
              style={{ animationDelay: `${i * 90}ms` }}
            >
              <div className="relative transition-transform duration-300 group-hover:-translate-y-1">
                <IconTile icon={s.icon} size="lg" gradient={(["aurora", "violet", "cyan", "pink"] as GradientName[])[i]} />
                <span className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-[10px] font-bold text-ink-100 ring-1 ring-ink-700">
                  {i + 1}
                </span>
              </div>
              <div className="mt-4 font-bold text-ink-50">{s.title}</div>
              <p className="mt-1 max-w-[220px] text-sm text-ink-400">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Engines */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <SectionTitle eyebrow="Under the hood" title="AI engines" text="Everything runs on your own backend — nothing is sent to third parties" />
          <Badge tone="accent">
            <Zap className="h-3.5 w-3.5" /> {summary?.total_frames ?? 0} analyses
          </Badge>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ENGINES.map((e, i) => (
            <div
              key={e.name}
              className="panel group animate-fade-up p-5 hover:-translate-y-1 hover:border-accent/30"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <IconTile icon={e.icon} gradient={e.gradient} size="sm" className="transition-transform duration-300 group-hover:scale-110" />
              <div className="mt-4 text-sm font-bold text-ink-50">{e.name}</div>
              <p className="mt-1 text-xs leading-snug text-ink-400">{e.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy */}
      <section className="panel grid grid-cols-1 items-center gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-600">Privacy first</div>
          <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink-50 sm:text-[28px]">
            Your pictures are never saved
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-400">
            Every photo and camera frame is analyzed in the server's memory and thrown away right after. Only numbers
            (scores and angles) are kept for your own session, and they expire automatically.
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            [ShieldCheck, "No pictures stored", "Nothing is written to disk — not even temporarily."],
            [Layers, "Private sessions", "Each browser gets its own session. Nobody sees your results."],
            [Eye, "No file names kept", "Uploaded file names can contain personal info, so they are dropped."],
            [Zap, "Auto-delete", "Idle sessions are erased after 2 hours. Reset any time."],
          ].map(([Icon, title, text]) => {
            const I = Icon as React.ComponentType<{ className?: string }>;
            return (
              <li key={title as string} className="flex gap-3 rounded-2xl border border-ink-700 bg-ink-850 p-4 transition-colors hover:bg-white">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                  <I className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-sm font-bold text-ink-50">{title as string}</div>
                  <p className="mt-0.5 text-xs leading-snug text-ink-400">{text as string}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* CTA band */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#4338ca] via-[#5b4bf5] to-[#0ea5e9] p-8 text-center text-white shadow-lift sm:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage: "radial-gradient(rgba(255,255,255,0.35) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        />
        <div className="relative flex flex-col items-center gap-4">
          <span className="float-slow grid h-14 w-14 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30">
            <ScanFace className="h-7 w-7" />
          </span>
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Ready to measure your focus?</h2>
          <p className="max-w-md text-[15px] text-white/80">Two minutes of live tracking is enough for your first AI improvement plan.</p>
          <Link
            href="/live"
            className="btn mt-2 h-12 bg-white px-7 text-[15px] text-[#4338ca] shadow-lg hover:-translate-y-0.5 hover:shadow-xl"
          >
            Get started <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function SectionTitle({ eyebrow, title, text, center }: { eyebrow: string; title: string; text?: string; center?: boolean }) {
  return (
    <div className={center ? "text-center" : ""}>
      <div className="text-xs font-bold uppercase tracking-[0.18em] text-accent">{eyebrow}</div>
      <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink-50 sm:text-[28px]">{title}</h2>
      {text && <p className="mt-1 text-sm text-ink-400">{text}</p>}
    </div>
  );
}
