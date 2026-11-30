import { useState } from 'react';
import { pct, TARGET_SHARE } from '../lib/metrics';

interface Series {
  name: string;
  color: string; // CSS var
  values: number[]; // NaN = no data
}

/** Weekly % ME+ trend. Single y-axis (0–100%), crosshair tooltip, direct labels. */
export function TrendChart({ series, weeks, currentWeek }: { series: Series[]; weeks: number; currentWeek: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 240, L = 40, R = 86, T = 14, B = 30;
  const iw = W - L - R, ih = H - T - B;
  const x = (w: number) => L + ((w - 1) / (weeks - 1)) * iw;
  const y = (v: number) => T + (1 - v) * ih;

  const path = (vals: number[]) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (Number.isNaN(v)) return void (pen = false);
      d += `${pen ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const lastIdx = (vals: number[]) => {
    for (let i = vals.length - 1; i >= 0; i--) if (!Number.isNaN(vals[i])) return i;
    return -1;
  };

  // Keep end labels from colliding.
  const ends = series
    .map((s) => ({ s, i: lastIdx(s.values) }))
    .filter((e) => e.i >= 0)
    .map((e) => ({ ...e, ly: y(e.s.values[e.i]) }))
    .sort((a, b) => a.ly - b.ly);
  for (let k = 1; k < ends.length; k++) if (ends[k].ly - ends[k - 1].ly < 16) ends[k].ly = ends[k - 1].ly + 16;

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * iw;
    setHover(Math.max(1, Math.min(currentWeek, Math.round((px / iw) * (weeks - 1)) + 1)));
  };

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Weekly share of learners at ME or above, by learning area">
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={L} x2={L + iw} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)" className="num">
              {v * 100}%
            </text>
          </g>
        ))}
        <line x1={L} x2={L + iw} y1={y(TARGET_SHARE)} y2={y(TARGET_SHARE)} stroke="var(--ink-2)" strokeDasharray="4 4" strokeWidth={1} />
        <text x={L + iw + 6} y={y(TARGET_SHARE) + 4} fontSize={11} fill="var(--ink-2)">
          Target {pct(TARGET_SHARE)}
        </text>
        {Array.from({ length: weeks }, (_, i) => (
          <text key={i} x={x(i + 1)} y={H - 10} textAnchor="middle" fontSize={11} fill={i + 1 > currentWeek ? 'var(--axis)' : 'var(--ink-2)'}>
            W{i + 1}
          </text>
        ))}
        {hover && <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ih} stroke="var(--axis)" strokeWidth={1} />}
        {series.map((s) => (
          <g key={s.name}>
            <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {s.values.map((v, i) =>
              Number.isNaN(v) ? null : (
                <circle key={i} cx={x(i + 1)} cy={y(v)} r={hover === i + 1 ? 5 : 3.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
              ),
            )}
          </g>
        ))}
        {ends.map((e) => (
          <text key={e.s.name} x={x(e.i + 1) + 10} y={e.ly + 4} fontSize={12} fill="var(--ink)" fontWeight={600}>
            {e.s.name}
          </text>
        ))}
        <rect x={L} y={T} width={iw} height={ih} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} onClick={onMove} />
      </svg>
      {hover && (
        <div
          className="tip"
          style={{ position: 'absolute', left: `${(x(hover) / W) * 100}%`, top: 0, transform: hover > weeks / 2 ? 'translateX(-105%)' : 'translateX(8px)' }}
        >
          <b>Week {hover}</b>
          {series.map((s) => (
            <div key={s.name}>
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: s.color, marginRight: 6 }} />
              {s.name}: {pct(s.values[hover - 1])} at ME+
            </div>
          ))}
        </div>
      )}
      <div className="legend" style={{ marginTop: 4 }}>
        {series.map((s) => (
          <span key={s.name}>
            <span className="sw" style={{ background: s.color, height: 4, borderRadius: 2, verticalAlign: 3 }} />
            {s.name}
          </span>
        ))}
        <span>
          <span className="sw" style={{ borderTop: '1px dashed var(--ink-2)', height: 0, borderRadius: 0, verticalAlign: 3 }} />
          Target
        </span>
      </div>
    </div>
  );
}
