"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-ink-800 pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink-50 sm:text-2xl">{title}</h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-400">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel min-w-0 p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-ink-100">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-ink-400">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  valueClass = "text-ink-100",
  size = "md",
}: {
  label: string;
  value: React.ReactNode;
  valueClass?: string;
  size?: "sm" | "md";
}) {
  return (
    <div className="min-w-0 rounded-md border border-ink-800 bg-ink-950 px-3 py-2.5">
      <div className="truncate text-xs text-ink-400">{label}</div>
      <div
        className={`mt-0.5 truncate font-semibold tabular-nums ${
          size === "sm" ? "text-sm" : "text-base sm:text-lg"
        } ${valueClass}`}
      >
        {value}
      </div>
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad" | "accent";
}) {
  const tones = {
    neutral: "border-ink-700 text-ink-300",
    good: "border-emerald-500/30 text-emerald-300",
    warn: "border-amber-500/30 text-amber-300",
    bad: "border-rose-500/30 text-rose-300",
    accent: "border-accent/30 text-accent",
  };
  return (
    <span
      className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Alert({
  kind,
  children,
}: {
  kind: "error" | "warn" | "ok";
  children: React.ReactNode;
}) {
  const styles = {
    error: "border-rose-500/30 bg-rose-500/10 text-rose-200",
    warn: "border-amber-500/30 bg-amber-500/10 text-amber-200",
    ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  };
  const Icon = kind === "error" ? XCircle : kind === "warn" ? AlertTriangle : CheckCircle2;
  return (
    <div
      role={kind === "ok" ? "status" : "alert"}
      className={`flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-sm ${styles[kind]}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  children,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      {Icon && <Icon className="h-6 w-6 text-ink-500" />}
      <p className="max-w-sm text-sm text-ink-400">{children}</p>
    </div>
  );
}

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-md border border-ink-800 bg-ink-950 px-3 py-2 text-sm text-ink-200 transition-colors hover:border-ink-700">
      <span className="min-w-0">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-ink-700 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-ink-200 after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-4 peer-checked:after:bg-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
      />
    </label>
  );
}

export function BulletList({
  items,
  empty,
}: {
  items: string[] | undefined;
  empty: string;
}) {
  if (!items || items.length === 0) {
    return <p className="text-sm text-ink-500">{empty}</p>;
  }
  return (
    <ul className="space-y-1.5 text-sm text-ink-300">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-500" aria-hidden />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}
