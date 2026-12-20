export function scoreHex(score: number): string {
  if (score >= 75) return "#4ade80";
  if (score >= 50) return "#facc15";
  if (score >= 30) return "#fb923c";
  return "#f87171";
}

export function scoreTextClass(score: number): string {
  if (score >= 75) return "text-emerald-400";
  if (score >= 50) return "text-yellow-400";
  if (score >= 30) return "text-orange-400";
  return "text-rose-400";
}
