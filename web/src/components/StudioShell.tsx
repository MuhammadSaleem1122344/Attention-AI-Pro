"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Camera,
  Home,
  Image as ImageIcon,
  ScanFace,
  Server,
  ShieldCheck,
} from "lucide-react";
import { useStudio } from "@/context/StudioContext";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/photo", label: "User Photo Session", icon: ImageIcon },
  { href: "/live", label: "Live WebSocket", icon: Camera },
  { href: "/analytics", label: "Grad-CAM & Reports", icon: BarChart3 },
];

export function StudioShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { backendConnected, backendUrl, setBackendUrl } = useStudio();

  const isActive = (href: string) => {
    const cleanPath = pathname.replace(/\/+$/, "") || "/";
    const cleanHref = href.replace(/\/+$/, "") || "/";
    return cleanPath === cleanHref;
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      {/* Top Floating Multi-Page Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-lg shadow-sky-500/25">
              <ScanFace className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">AttentionAI Pro</div>
              <div className="text-[10px] text-slate-400">
                Next.js · MediaPipe · YOLOv8 · TensorFlow
              </div>
            </div>
          </Link>

          {/* Multi-Page Navigation Pills */}
          <nav className="flex flex-wrap items-center gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-sky-400/60 bg-gradient-to-r from-sky-500/20 to-indigo-500/20 text-white shadow-sm shadow-sky-500/15"
                      : "border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900/80 hover:text-slate-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Status & Backend Quick Input */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              User-Face Only
            </span>
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-1">
              <Server
                className={`h-3.5 w-3.5 ${
                  backendConnected ? "text-emerald-400" : "text-amber-400"
                }`}
              />
              <input
                type="text"
                value={backendUrl}
                onChange={(e) => setBackendUrl(e.target.value)}
                aria-label="Backend API URL"
                className="w-36 bg-transparent text-[11px] text-slate-200 outline-none"
              />
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
        {children}
      </div>
    </div>
  );
}
