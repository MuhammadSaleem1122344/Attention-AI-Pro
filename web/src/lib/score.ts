export function scoreHex(score: number): string {
  if (score >= 75) return "#10b981";
  if (score >= 50) return "#e0a106";
  if (score >= 30) return "#f97316";
  return "#ef4444";
}

export function scoreTextClass(score: number): string {
  if (score >= 75) return "text-emerald-600";
  if (score >= 50) return "text-amber-600";
  if (score >= 30) return "text-orange-500";
  return "text-rose-600";
}
