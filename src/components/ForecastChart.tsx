import type { ForecastPoint } from "@/lib/types";
import { inrShort, fmtDate } from "@/lib/format";

export function ForecastChart({ points, buffer, opening, asOf, height = 220 }: { points: ForecastPoint[]; buffer: number; opening: number; asOf: string; height?: number }) {
  if (!points.length) return null;
  const W = 720, H = height, pl = 64, pr = 16, pt = 14, pb = 28;
  const series = [{ date: asOf, balance: opening }, ...points];
  const vals = series.map((p) => p.balance).concat([buffer, 0]);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad; hi += pad;
  const x = (i: number) => pl + (i / (series.length - 1)) * (W - pl - pr);
  const y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const d = series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join("");
  const area = `${d}L${x(series.length - 1)},${y(lo)}L${x(0)},${y(lo)}Z`;
  const ticks = 4;
  const minI = series.reduce((m, p, i) => (p.balance < series[m].balance ? i : m), 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Projected balance for the next ${points.length} days, lowest ${inrShort(series[minI].balance)} on ${fmtDate(series[minI].date)}`}>
      {Array.from({ length: ticks + 1 }, (_, i) => lo + ((hi - lo) * i) / ticks).map((v, i) => (
        <g key={i}>
          <line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="#e7e9e2" />
          <text x={pl - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#7c8496" className="num">{inrShort(v)}</text>
        </g>
      ))}
      <rect x={pl} width={W - pl - pr} y={y(buffer)} height={Math.max(0, y(lo) - y(buffer))} fill="#a3122a" opacity="0.06" />
      <line x1={pl} x2={W - pr} y1={y(buffer)} y2={y(buffer)} stroke="#a3122a" strokeDasharray="4 4" opacity="0.7" />
      <text x={W - pr} y={y(buffer) - 6} textAnchor="end" fontSize="11" fill="#a3122a">Buffer {inrShort(buffer)}</text>
      <path d={area} fill="#1c2536" opacity="0.05" />
      <path d={d} fill="none" stroke="#1c2536" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x(minI)} cy={y(series[minI].balance)} r="4" fill="#fbfbf8" stroke="#a3122a" strokeWidth="2" />
      {[0, Math.floor((series.length - 1) / 2), series.length - 1].map((i) => (
        <text key={i} x={x(i)} y={H - 8} fontSize="11" fill="#7c8496" textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"}>{fmtDate(series[i].date)}</text>
      ))}
    </svg>
  );
}
