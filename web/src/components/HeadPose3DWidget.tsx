"use client";

import React, { useEffect, useRef } from "react";
import { Box } from "lucide-react";
import { Badge, Panel, Stat } from "@/components/ui";
import { scoreHex } from "@/lib/score";
import type { GazePoseData } from "@/types/attention";

interface Point3D {
  x: number;
  y: number;
  z: number;
}

const HEAD_VERTS: Point3D[] = [
  // Outer skull octagon (front)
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
  // Eyes, nose and mouth anchors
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

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let animId = 0;
    let idleTick = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 200;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (!reduceMotion) idleTick += 0.02;
      const gp = poseRef.current.gazePose;
      const yawDeg = gp ? gp.yaw : Math.sin(idleTick) * 18;
      const pitchDeg = gp ? gp.pitch : Math.cos(idleTick * 0.7) * 10;
      const rollDeg = gp ? gp.roll : 0;

      const yaw = (yawDeg * Math.PI) / 180;
      const pitch = (pitchDeg * Math.PI) / 180;
      const roll = (rollDeg * Math.PI) / 180;

      // Scale the model so it always fits the canvas, whatever its size.
      const fit = Math.min(w, h) / 170;
      const ringR = Math.min(w, h) * 0.42;

      const rotate = (p: Point3D): Point3D => {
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
          x: w / 2 + p.x * scale * 1.45 * fit,
          y: h / 2 + p.y * scale * 1.45 * fit,
        };
      };

      ctx.strokeStyle = "rgba(30,36,64,0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, ringR, ringR, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, ringR, ringR * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();

      const pts = HEAD_VERTS.map(rotate).map(project);
      const accent = gp ? scoreHex(poseRef.current.score) : "#8a93aa";

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      for (const [a, b] of HEAD_EDGES) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }

      for (const idx of [13, 14, 15]) {
        ctx.fillStyle = idx === 15 ? "#0f1430" : "#5b4bf5";
        ctx.beginPath();
        ctx.arc(pts[idx].x, pts[idx].y, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gaze ray from between the eyes
      const gx = gp ? gp.gaze_x : Math.sin(idleTick * 1.3) * 0.25;
      const gy = gp ? gp.gaze_y : Math.cos(idleTick) * 0.15;
      const rayEnd = project(rotate({ x: gx * 55, y: -12 + gy * 45, z: 110 }));
      const eyeMidX = (pts[13].x + pts[14].x) / 2;
      const eyeMidY = (pts[13].y + pts[14].y) / 2;

      ctx.strokeStyle = "#5b4bf5";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(eyeMidX, eyeMidY);
      ctx.lineTo(rayEnd.x, rayEnd.y);
      ctx.stroke();

      ctx.fillStyle = "#5b4bf5";
      ctx.beginPath();
      ctx.arc(rayEnd.x, rayEnd.y, 3.5, 0, Math.PI * 2);
      ctx.fill();

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <Panel
      title="Head pose & gaze"
      icon={Box}
      gradient="violet"
      actions={<Badge tone={gazePose ? "accent" : "neutral"}>{gazePose ? "Live" : "Idle"}</Badge>}
    >
      <canvas
        ref={canvasRef}
        className="h-[180px] w-full sm:h-[200px]"
        role="img"
        aria-label={
          gazePose
            ? `Head pose: yaw ${gazePose.yaw}, pitch ${gazePose.pitch}, roll ${gazePose.roll} degrees`
            : "Head pose preview"
        }
      />
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat size="sm" label="Yaw" value={gazePose ? `${gazePose.yaw}°` : "—"} />
        <Stat size="sm" label="Pitch" value={gazePose ? `${gazePose.pitch}°` : "—"} />
        <Stat size="sm" label="Roll" value={gazePose ? `${gazePose.roll}°` : "—"} />
      </div>
    </Panel>
  );
}
