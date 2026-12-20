"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Camera,
  Cpu,
  Flame,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import { HeadPose3DWidget } from "@/components/HeadPose3DWidget";
import { KpiStrip } from "@/components/KpiStrip";
import { useStudio } from "@/context/StudioContext";

export default function OverviewPage() {
  const { backendConnected, latestTelemetry, summary } = useStudio();

  const workspaceCards = [
    {
      href: "/photo",
      title: "User Photo Session",
      desc: "Upload your portrait photo (or browser snapshot) for full single-page MediaPipe, YOLOv8, TensorFlow Grad-CAM, 3D pose & coaching analysis.",
      badge: "Any photo · AI coaching",
      icon: ImageIcon,
      accent: "from-sky-500/20 to-cyan-500/10 border-sky-400/30",
    },
    {
      href: "/live",
      title: "Live WebSocket Stream",
      desc: "Real-time bidirectional /ws/attention camera streaming with live FPS, EMA smoothing, blink counter, phone alerts, and 3D head telemetry.",
      badge: "Real-Time WS",
      icon: Camera,
      accent: "from-indigo-500/20 to-violet-500/10 border-indigo-400/30",
    },
    {
      href: "/analytics",
      title: "Grad-CAM, YOLO & Reports",
      desc: "Inspect TensorFlow Grad-CAM vs Landmark Saliency heatmaps, YOLOv8 object audit tables, live Attention vs Fatigue trends, and export JSON/CSV.",
      badge: "Deep Audit & Export",
      icon: BarChart3,
      accent: "from-emerald-500/20 to-teal-500/10 border-emerald-400/30",
    },
  ];

  const engines = [
    { name: "MediaPipe 478-Mesh", detail: "3D landmarks, iris gaze, EAR/MAR, 52 blendshapes", icon: Layers },
    { name: "YOLOv8 Object Guard", detail: "Cell phone & multi-person workspace distraction", icon: Cpu },
    { name: "TensorFlow Grad-CAM", detail: "MobileNetV2 neural clarity & saliency map", icon: Flame },
    { name: "FastAPI WebSocket", detail: "Full-duplex real-time telemetry streaming", icon: Wifi },
    { name: "Face Quality Check", detail: "Flags unclear faces and still analyzes every photo", icon: ShieldCheck },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* 3D Hero Banner */}
      <section className="card-3d relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
              {backendConnected
                ? "All Computer Vision Engines Ready"
                : "Connecting to FastAPI Backend..."}
            </div>
            <h1 className="bg-gradient-to-r from-white via-sky-100 to-indigo-300 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
              AttentionAI Pro — Focus Intelligence Studio
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
              Analyze user attention, eye gaze, 3D head pose, visual fatigue, facial expressions,
              and workspace distractions using MediaPipe, YOLOv8, and TensorFlow Grad-CAM across
              dedicated Photo, Live WebSocket, and Deep Analytics pages.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/photo"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/25 transition hover:scale-[1.02]"
              >
                <ImageIcon className="h-4 w-4" />
                Open User Photo Session
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/live"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-sky-400/50 hover:bg-slate-800"
              >
                <Camera className="h-4 w-4 text-sky-400" />
                Launch Live WebSocket
              </Link>
            </div>
          </div>

          <div className="float-slow">
            <HeadPose3DWidget
              gazePose={latestTelemetry?.gaze_pose ?? null}
              attentionScore={latestTelemetry?.attention_score ?? 0}
            />
          </div>
        </div>
      </section>

      {/* Live Telemetry Snapshot (if any) */}
      <KpiStrip data={latestTelemetry} />

      {/* Multi-Page Navigation Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {workspaceCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className={`card-3d group flex flex-col justify-between rounded-2xl bg-gradient-to-br p-5 hover:-translate-y-1 hover:shadow-glow ${card.accent}`}
            >
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#22d3ee] text-white shadow-glow transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-white/10 bg-slate-950/60 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                    {card.badge}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-white">{card.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{card.desc}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 transition group-hover:translate-x-1">
                Enter Workspace <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Active Engine Architecture Strip */}
      <section className="card-3d rounded-2xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">Active Multimodal Backend Pipeline</h3>
          <span className="text-xs text-slate-400">
            Session Captures: <strong className="text-sky-300">{summary?.total_frames ?? 0}</strong> ·
            Avg Attention: <strong className="text-emerald-300">{summary?.avg_attention_score ?? 0}%</strong>
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {engines.map((eng) => {
            const Icon = eng.icon;
            return (
              <div
                key={eng.name}
                className="rounded-xl border border-white/[0.06] bg-ink-950/50 p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/40"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                  <Icon className="h-3.5 w-3.5" />
                  {eng.name}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-400">{eng.detail}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
