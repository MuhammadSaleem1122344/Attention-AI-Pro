"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, Image as ImageIcon, ScanFace, Video } from "lucide-react";
import { useStudio } from "@/context/StudioContext";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/photo", label: "Photo analysis", icon: ImageIcon },
  { href: "/live", label: "Live camera", icon: Video },
  { href: "/analytics", label: "Reports", icon: BarChart3 },
];

function useActive() {
  const pathname = usePathname() || "/";
  const clean = pathname.replace(/\/+$/, "") || "/";
  return (href: string) => clean === (href.replace(/\/+$/, "") || "/");
}

/** Desktop nav with a pill that slides to the active item. */
function DesktopNav() {
  const isActive = useActive();
  const navRef = useRef<HTMLElement | null>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const activeHref = NAV_ITEMS.find((i) => isActive(i.href))?.href;

  useLayoutEffect(() => {
    const measure = () => {
      const nav = navRef.current;
      const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      setPill(nav && el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [activeHref]);

  return (
    <nav
      ref={navRef}
      className="relative ml-6 hidden items-center gap-1 rounded-2xl border border-ink-700 bg-ink-850 p-1 lg:flex"
      aria-label="Main"
    >
      {pill && (
        <span
          aria-hidden
          className="absolute top-1 h-9 rounded-xl bg-white shadow-[0_1px_2px_rgba(16,24,64,0.08),0_4px_12px_-4px_rgba(91,75,245,0.35)] ring-1 ring-ink-700 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`relative z-10 inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors duration-300 ${
              active ? "text-accent" : "text-ink-400 hover:text-ink-100"
            }`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function StudioShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const isActive = useActive();
  const { backendConnected, backendUrl, setBackendUrl } = useStudio();

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="backdrop" aria-hidden />

      <header className="sticky top-0 z-30 border-b border-ink-700 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#5b4bf5] via-[#4f6bff] to-[#0ea5e9] text-white shadow-glow transition-transform duration-500 group-hover:rotate-[8deg] group-hover:scale-105">
              <ScanFace className="h-5 w-5" />
            </span>
            <span className="hidden font-[family-name:var(--font-display)] text-[16px] font-bold tracking-tight text-ink-50 min-[400px]:inline">
              AttentionAI <span className="text-gradient">Pro</span>
            </span>
          </Link>

          <DesktopNav />

          {/* Backend endpoint */}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span
              className={`hidden rounded-full px-2.5 py-1 text-xs font-semibold sm:inline ${
                backendConnected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              {backendConnected ? "Connected" : "Not connected"}
            </span>
            <label
              className="flex h-9 min-w-0 items-center gap-2 rounded-xl border border-ink-700 bg-ink-850 px-3 transition-all focus-within:border-accent focus-within:bg-white focus-within:ring-4 focus-within:ring-accent/10"
              title={backendConnected ? "Backend connected" : "Backend not reachable"}
            >
              <span aria-hidden className="relative flex h-2.5 w-2.5 shrink-0">
                {backendConnected && (
                  <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-emerald-500" />
                )}
                <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${backendConnected ? "bg-emerald-500" : "bg-amber-500"}`} />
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
        <nav className="no-scrollbar overflow-x-auto border-t border-ink-800 lg:hidden" aria-label="Main">
          <div className="mx-auto flex max-w-7xl gap-1 px-2 py-1.5 sm:px-4">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all duration-300 ${
                    active ? "bg-accent/10 text-accent" : "text-ink-400 hover:bg-ink-850 hover:text-ink-100"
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
      <main key={pathname} className="page-enter mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-ink-700 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-ink-400 sm:flex-row sm:px-6">
          <span className="flex items-center gap-2 font-semibold text-ink-200">
            <ScanFace className="h-4 w-4 text-accent" /> AttentionAI Pro
          </span>
          <span>MediaPipe · YOLOv8 · TensorFlow Grad-CAM · runs on your own computer</span>
        </div>
      </footer>
    </div>
  );
}
