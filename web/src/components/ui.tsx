"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

type IconType = React.ComponentType<{ className?: string }>;

export const GRADIENTS = {
  violet: "from-[#7c3aed] to-[#5b4bf5]",
  aurora: "from-[#5b4bf5] via-[#4f6bff] to-[#0ea5e9]",
  cyan: "from-[#06b6d4] to-[#2563eb]",
  pink: "from-[#ec4899] to-[#8b5cf6]",
  green: "from-[#10b981] to-[#0891b2]",
  amber: "from-[#f59e0b] to-[#f97316]",
  rose: "from-[#f43f5e] to-[#e11d48]",
} as const;
export type GradientName = keyof typeof GRADIENTS;

/** Rounded square with a gradient fill, used behind icons. */
export function IconTile({
  icon: Icon,
  gradient = "aurora",
  size = "md",
  className = "",
}: {
  icon: IconType;
  gradient?: GradientName;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = { sm: "h-8 w-8 rounded-lg", md: "h-10 w-10 rounded-xl", lg: "h-12 w-12 rounded-2xl" }[size];
  const icon = { sm: "h-4 w-4", md: "h-5 w-5", lg: "h-6 w-6" }[size];
  return (
    <span
      className={`grid shrink-0 place-items-center bg-gradient-to-br ${GRADIENTS[gradient]} text-white shadow-[0_6px_16px_-6px_rgba(79,70,229,0.5)] ${dims} ${className}`}
    >
      <Icon className={icon} />
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  highlight,
  description,
  actions,
  icon,
}: {
  eyebrow?: string;
  title: string;
  /** Part of the title shown with the gradient. */
  highlight?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: IconType;
}) {
  return (
    <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        {icon && <IconTile icon={icon} size="lg" className="hidden sm:grid" />}
        <div className="min-w-0">
          {eyebrow && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full animate-pulse bg-accent" />
              {eyebrow}
            </div>
          )}
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-ink-50 sm:text-4xl">
            {title} {highlight && <span className="text-gradient">{highlight}</span>}
          </h1>
          {description && (
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-400">{description}</p>
          )}
        </div>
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
  icon,
  gradient = "aurora",
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  icon?: IconType;
  gradient?: GradientName;
}) {
  return (
    <section className={`panel min-w-0 p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            {icon && <IconTile icon={icon} gradient={gradient} size="sm" />}
            <div className="min-w-0">
              {title && <h2 className="text-sm font-semibold text-ink-50">{title}</h2>}
              {description && <p className="mt-0.5 text-xs text-ink-400">{description}</p>}
            </div>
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
  valueClass = "text-ink-50",
  size = "md",
}: {
  label: string;
  value: React.ReactNode;
  valueClass?: string;
  size?: "sm" | "md";
}) {
  return (
    <div className="min-w-0 rounded-xl border border-ink-700 bg-ink-850 px-3 py-2.5 transition-colors duration-300 hover:border-accent/30 hover:bg-white">
      <div className="truncate text-[11px] font-medium uppercase tracking-wider text-ink-500">{label}</div>
      <div
        className={`mt-1 truncate font-semibold tabular-nums ${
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
  pulse = false,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad" | "accent";
  pulse?: boolean;
}) {
  const tones = {
    neutral: { box: "border-ink-700 bg-white text-ink-300", dot: "bg-ink-500" },
    good: { box: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
    warn: { box: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500" },
    bad: { box: "border-rose-200 bg-rose-50 text-rose-700", dot: "bg-rose-500" },
    accent: { box: "border-accent/20 bg-accent/[0.07] text-accent", dot: "bg-accent" },
  }[tone];
  return (
    <span
      className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-semibold ${tones.box}`}
    >
      {pulse && (
        <span className="relative flex h-2 w-2">
          <span className={`absolute inline-flex h-full w-full animate-pulse-ring rounded-full ${tones.dot}`} />
          <span className={`relative inline-flex h-2 w-2 rounded-full ${tones.dot}`} />
        </span>
      )}
      {children}
    </span>
  );
}

export function Alert({
  kind,
  children,
  action,
}: {
  kind: "error" | "warn" | "ok" | "info";
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const styles = {
    error: { box: "border-rose-200 bg-rose-50 text-rose-800", bar: "bg-rose-500", icon: XCircle },
    warn: { box: "border-amber-200 bg-amber-50 text-amber-800", bar: "bg-amber-500", icon: AlertTriangle },
    ok: { box: "border-emerald-200 bg-emerald-50 text-emerald-800", bar: "bg-emerald-500", icon: CheckCircle2 },
    info: { box: "border-accent/20 bg-accent/[0.06] text-indigo-900", bar: "bg-accent", icon: Info },
  }[kind];
  const Icon = styles.icon;
  return (
    <div
      role={kind === "ok" || kind === "info" ? "status" : "alert"}
      className={`relative flex animate-fade-up flex-wrap items-start gap-3 overflow-hidden rounded-xl border py-3 pl-5 pr-4 text-sm shadow-sm ${styles.box}`}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${styles.bar}`} />
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1 break-words leading-relaxed">{children}</span>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon?: IconType;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-10 text-center">
      {Icon && <IconTile icon={Icon} size="lg" className="float-slow" />}
      {title && <p className="text-sm font-semibold text-ink-100">{title}</p>}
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
    <label
      className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm transition-all duration-300 ${
        checked
          ? "border-accent/40 bg-accent/[0.08] text-ink-50"
          : "border-ink-700 bg-white text-ink-300 hover:border-ink-600"
      }`}
    >
      <span className="min-w-0">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-ink-700 transition-colors duration-300 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform after:duration-300 peer-checked:bg-gradient-to-r peer-checked:from-[#5b4bf5] peer-checked:to-[#0ea5e9] peer-checked:after:translate-x-4 peer-checked:after:bg-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
      />
    </label>
  );
}

export function BulletList({
  items,
  empty,
  tone = "accent",
}: {
  items: string[] | undefined;
  empty: string;
  tone?: "accent" | "good";
}) {
  if (!items || items.length === 0) {
    return <p className="text-sm text-ink-500">{empty}</p>;
  }
  return (
    <ul className="space-y-2 text-sm text-ink-300">
      {items.map((item, i) => (
        <li key={i} className="flex animate-fade-up gap-2.5" style={{ animationDelay: `${i * 50}ms` }}>
          <span
            className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${tone === "good" ? "bg-emerald-500" : "bg-accent"}`}
            aria-hidden
          />
          <span className="min-w-0 leading-relaxed">{item}</span>
        </li>
      ))}
    </ul>
  );
}
