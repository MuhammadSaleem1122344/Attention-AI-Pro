"use client";

import React, { useEffect, useRef } from "react";
import type { GazePoseData } from "@/types/attention";

interface Point3D {
  x: number;
  y: number;
  z: number;
}

const HEAD_VERTS: Point3D[] = [
  // Outer skull octagon (front z = +26, back z = -26)
  { x: 0, y: -56, z: 18 },   // 0 top forehead
  { x: 40, y: -40, z: 14 },  // 1 top-right
  { x: 46, y: 4, z: 12 },    // 2 mid-right
  { x: 30, y: 46, z: 16 },   // 3 jaw-right
  { x: 0, y: 62, z: 22 },    // 4 chin
  { x: -30, y: 46, z: 16 },  // 5 jaw-left
  { x: -46, y: 4, z: 12 },   // 6 mid-left
  { x: -40, y: -40, z: 14 }, // 7 top-left
  // Back rim
  { x: 0, y: -52, z: -28 },  // 8
  { x: 40, y: -22, z: -28 }, // 9
  { x: 34, y: 34, z: -26 },  // 10
  { x: -34, y: 34, z: -26 }, // 11
  { x: -40, y: -22, z: -28 },// 12
  // Eyes & nose anchor
  { x: -18, y: -12, z: 30 }, // 13 left eye
  { x: 18, y: -12, z: 30 },  // 14 right eye
  { x: 0, y: 8, z: 42 },     // 15 nose tip
  { x: -16, y: 30, z: 26 },  // 16 mouth left
  { x: 16, y: 30, z: 26 },   // 17 mouth right
];

const HEAD_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0],
  [8, 9], [9, 10], [10, 11], [11, 12], [12, 8],
  [0, 8], [1, 9], [3, 10], [5, 11], [7, 12],
  [13, 15], [14, 15], [13, 14], [16, 17], [15, 16], [15, 17],
];

export function HeadPose3DWidget({
  gazePose,
  attentionScore = 0,
}: {
  gazePose: GazePoseData | null;
  attentionScore?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseRef = useRef<{ gazePose: GazePoseData | null; score: number }>({
    gazePose,
    score: attentionScore,
  });

  useEffect(() => {
    poseRef.current = { gazePose, score: attentionScore };
  }, [gazePose, attentionScore]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let idleTick = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 220;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      idleTick += 0.025;
      const gp = poseRef.current.gazePose;
      const yawDeg = gp ? gp.yaw : Math.sin(idleTick) * 18;
      const pitchDeg = gp ? gp.pitch : Math.cos(idleTick * 0.7) * 10;
      const rollDeg = gp ? gp.roll : 0;

      const yaw = (yawDeg * Math.PI) / 180;
      const pitch = (pitchDeg * Math.PI) / 180;
      const roll = (rollDeg * Math.PI) / 180;

      const rotate = (p: Point3D): Point3D => {
        // Pitch (X), Yaw (Y), Roll (Z)
        const y1 = p.y * Math.cos(pitch) - p.z * Math.sin(pitch);
        const z1 = p.z * Math.cos(pitch) + p.y * Math.sin(pitch);
        const x2 = p.x * Math.cos(yaw) + z1 * Math.sin(yaw);
        const z2 = z1 * Math.cos(yaw) - p.x * Math.sin(yaw);
        const x3 = x2 * Math.cos(roll) - y1 * Math.sin(roll);
        const y3 = y1 * Math.cos(roll) + x2 * Math.sin(roll);
        return { x: x3, y: y3, z: z2 };
      };

      const project = (p: Point3D) => {
        const fov = 240;
        const scale = fov / (fov + p.z + 120);
        return {
          x: w / 2 + p.x * scale * 1.45,
          y: h / 2 + p.y * scale * 1.45,
          scale,
        };
      };

      // Draw outer 3D gimbal ring
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, 86, 86, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, 86, 26, 0, 0, Math.PI * 2);
      ctx.stroke();

      const transformed = HEAD_VERTS.map(rotate);
      const pts = transformed.map(project);

      const accent =
        !gp
          ? "#38bdf8"
          : poseRef.current.score >= 75
          ? "#22c55e"
          : poseRef.current.score >= 50
          ? "#eab308"
          : "#f97316";

      // Draw wireframe edges
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      for (const [a, b] of HEAD_EDGES) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }

      // Draw glowing eye + nose nodes
      for (const idx of [13, 14, 15]) {
        ctx.fillStyle = idx === 15 ? "#f8fafc" : "#38bdf8";
        ctx.beginPath();
        ctx.arc(pts[idx].x, pts[idx].y, idx === 15 ? 4 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw 3D Gaze Ray from nose/eye midpoint
      const gx = gp ? gp.gaze_x : Math.sin(idleTick * 1.3) * 0.25;
      const gy = gp ? gp.gaze_y : Math.cos(idleTick) * 0.15;
      const rayEnd = project(
        rotate({ x: gx * 55, y: -12 + gy * 45, z: 110 })
      );
      const eyeMidX = (pts[13].x + pts[14].x) / 2;
      const eyeMidY = (pts[13].y + pts[14].y) / 2;

      ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(eyeMidX, eyeMidY);
      ctx.lineTo(rayEnd.x, rayEnd.y);
      ctx.stroke();

      ctx.fillStyle = "#7dd3fc";
      ctx.beginPath();
      ctx.arc(rayEnd.x, rayEnd.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="card-3d rounded-2xl p-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-bold text-slate-100">3D Head &amp; Gaze Vector</span>
        <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
          {gazePose ? "Live Telemetry" : "3D Idle Orbit"}
        </span>
      </div>
      <canvas ref={canvasRef} className="h-[210px] w-full" />
      <div className="mt-1 grid grid-cols-3 gap-2 text-center text-[11px]">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 py-1">
          <span className="text-slate-400">Yaw </span>
          <strong className="text-white">{gazePose ? `${gazePose.yaw}°` : "—"}</strong>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 py-1">
          <span className="text-slate-400">Pitch </span>
          <strong className="text-white">{gazePose ? `${gazePose.pitch}°` : "—"}</strong>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 py-1">
          <span className="text-slate-400">Roll </span>
          <strong className="text-white">{gazePose ? `${gazePose.roll}°` : "—"}</strong>
        </div>
      </div>
    </div>
  );
}
