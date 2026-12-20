"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, Image as ImageIcon, ScanFace, Video } from "lucide-react";
import { useStudio } from "@/context/StudioContext";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/photo", label: "Photo analysis", icon: ImageIcon },
  { href: "/live", label: "Live stream", icon: Video },
  { href: "/analytics", label: "Reports", icon: BarChart3 },
];

function AuroraBackdrop() {
  return (
    <div className="aurora" aria-hidden>
      <div className="aurora-blob animate-drift" style={{ width: 620, height: 620, left: -180, top: -220, background: "#7c5cff" }} />
      <div className="aurora-blob animate-drift-rev" style={{ width: 520, height: 520, right: -160, top: 160, background: "#22d3ee", opacity: 0.3 }} />
      <div className="aurora-blob animate-drift" style={{ width: 480, height: 480, left: "30%", bottom: -260, background: "#f472b6", opacity: 0.22, animationDelay: "-6s" }} />
      <div className="aurora-grid" />
    </div>
  );
}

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
      <AuroraBackdrop />

      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-950/60 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#7c5cff] via-[#5b7cff] to-[#22d3ee] text-white shadow-glow transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105">
              <ScanFace className="h-5 w-5" />
            </span>
            <span className="hidden text-[15px] font-semibold tracking-tight text-ink-50 min-[400px]:inline">
              AttentionAI <span className="text-gradient">Pro</span>
            </span>
          </Link>

          {/* Desktop navigation */}
          <nav className="ml-6 hidden items-center gap-1 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-1 lg:flex" aria-label="Main">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition-all duration-300 ${
                    active
                      ? "bg-gradient-to-r from-[#7c5cff]/80 to-[#22d3ee]/50 text-white shadow-glow"
                      : "text-ink-400 hover:bg-white/[0.06] hover:text-ink-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Backend endpoint */}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span className={`hidden text-xs font-medium sm:inline ${backendConnected ? "text-emerald-300" : "text-amber-300"}`}>
              {backendConnected ? "Connected" : "Not connected"}
            </span>
            <label
              className="flex h-9 min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-ink-950/60 px-3 transition-colors focus-within:border-accent"
              title={backendConnected ? "Backend connected" : "Backend not reachable"}
            >
              <span aria-hidden className="relative flex h-2.5 w-2.5 shrink-0">
                {backendConnected && (
                  <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-emerald-400" />
                )}
                <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${backendConnected ? "bg-emerald-400" : "bg-amber-400"}`} />
              </span>
              <span className="sr-only">Backend API URL</span>
              <input
                type="url"
                inputMode="url"
                spellCheck={false}
                value={backendUrl}
                onChange={(e) => setBackendUrl(e.target.value)}
                className="w-36 min-w-0 bg-transparent font-mono text-xs text-ink-200 outline-none sm:w-48"
              />
            </label>
          </div>
        </div>

        {/* Mobile / tablet navigation */}
        <nav className="no-scrollbar overflow-x-auto border-t border-white/[0.06] lg:hidden" aria-label="Main">
          <div className="mx-auto flex max-w-7xl gap-1 px-2 py-1.5 sm:px-4">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-300 ${
                    active
                      ? "bg-gradient-to-r from-[#7c5cff]/80 to-[#22d3ee]/50 text-white"
                      : "text-ink-400 hover:text-ink-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* key={pathname} replays the enter animation on every page change */}
      <main key={pathname} className="page-enter mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>

      <footer className="mx-auto w-full max-w-7xl px-4 pb-6 text-center text-xs text-ink-500 sm:px-6">
        AttentionAI Pro · MediaPipe · YOLOv8 · TensorFlow Grad-CAM
      </footer>
    </div>
  );
}
