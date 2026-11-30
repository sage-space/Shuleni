import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { levelCode, levelName } from '../data/cbc';
import type { RubricLevel } from '../data/types';

// ---------- Hash router ----------

export function useRoute(): string[] {
  const get = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [parts, setParts] = useState(get);
  useEffect(() => {
    const on = () => {
      setParts(get());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parts;
}

export const go = (path: string) => {
  window.location.hash = path;
};

// ---------- Tooltip (hover on desktop, tap on touch) ----------

type Tip = { x: number; y: number; content: ReactNode } | null;
const TipCtx = createContext<(t: Tip) => void>(() => {});

export function TooltipProvider({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<Tip>(null);
  useEffect(() => {
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, []);
  let style: React.CSSProperties | undefined;
  if (tip) {
    const left = Math.min(tip.x + 12, window.innerWidth - 272);
    const top = tip.y + 16 + 120 > window.innerHeight ? tip.y - 100 : tip.y + 16;
    style = { left: Math.max(8, left), top };
  }
  return (
    <TipCtx.Provider value={setTip}>
      {children}
      {tip && (
        <div className="tip" role="tooltip" style={style}>
          {tip.content}
        </div>
      )}
    </TipCtx.Provider>
  );
}

/** Spread onto any element to give it a tooltip. */
export function useTip() {
  const set = useContext(TipCtx);
  return useCallback(
    (content: ReactNode) => ({
      onMouseMove: (e: React.MouseEvent) => set({ x: e.clientX, y: e.clientY, content }),
      onMouseLeave: () => set(null),
      onClick: (e: React.MouseEvent) => set({ x: e.clientX, y: e.clientY, content }),
    }),
    [set],
  );
}

// ---------- Colour scales ----------

// Sequential jacaranda (light → dark) for "% of learners at ME or above".
const SEQ = ['#efeafd', '#e2d9fb', '#d3c6f8', '#c2b1f4', '#b09bef', '#9d84ea', '#8a6ee3', '#7858db', '#6746cf', '#5838be', '#4b2ea8', '#3f2691', '#331f78'];

export function seqStyle(share: number): React.CSSProperties {
  if (Number.isNaN(share)) return {};
  const i = Math.max(0, Math.min(SEQ.length - 1, Math.round(share * (SEQ.length - 1))));
  return { background: SEQ[i], color: i >= 7 ? '#ffffff' : '#191919' };
}

export function SeqLegend({ label }: { label: string }) {
  return (
    <span>
      0%
      <span className="ramp" aria-hidden>
        {SEQ.filter((_, i) => i % 2 === 0).map((c) => (
          <i key={c} style={{ background: c }} />
        ))}
      </span>
      100% {label}
    </span>
  );
}

export function LevelBadge({ level, w = 30, h = 24 }: { level?: RubricLevel; w?: number; h?: number }) {
  return (
    <span className={`lv lv-${level ?? 0}`} style={{ width: w, height: h }} title={level ? levelName(level) : 'No result'}>
      {level ? levelCode(level) : '·'}
    </span>
  );
}

export function LevelLegend() {
  return (
    <span className="legend">
      {([4, 3, 2, 1] as RubricLevel[]).map((l) => (
        <span key={l}>
          <LevelBadge level={l} w={26} h={18} /> {levelName(l)}
        </span>
      ))}
    </span>
  );
}

export function WarnPill({ children }: { children: ReactNode }) {
  return (
    <span className="pill warn">
      <span aria-hidden>▲</span>
      {children}
    </span>
  );
}

export function GoodPill({ children }: { children: ReactNode }) {
  return (
    <span className="pill good">
      <span aria-hidden>✓</span>
      {children}
    </span>
  );
}

export const fmtDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-KE', { weekday: 'short', day: 'numeric', month: 'short' });

// ---------- Small graphics ----------

/** Ring gauge: a share drawn as an arc, the figure in the middle. */
export function Ring({ value, size = 150, stroke = 14, track = 'rgba(255,255,255,0.15)', color = '#ffd27a', label, sub, ink = 'currentColor' }: {
  value: number; size?: number; stroke?: number; track?: string; color?: string; label: string; sub?: string; ink?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label} ${sub ?? ''}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fill={ink} fontSize={size * 0.24} fontWeight={780} style={{ letterSpacing: '-0.03em' }}>
        {label}
      </text>
      {sub && (
        <text x="50%" y={size / 2 + size * 0.19} textAnchor="middle" fill={ink} opacity={0.7} fontSize={Math.max(11, size * 0.085)} fontWeight={600}>
          {sub}
        </text>
      )}
    </svg>
  );
}

/** Sparkline over weeks; NaN = gap. Last point marked. */
export function Spark({ values, color = 'var(--brand)', height = 40, target }: { values: number[]; color?: string; height?: number; target?: number }) {
  const W = 200, H = height, pad = 4;
  const pts = values.map((v, i) => ({ v, x: pad + (i / Math.max(1, values.length - 1)) * (W - 2 * pad), y: pad + (1 - v) * (H - 2 * pad) }));
  let d = '';
  let pen = false;
  for (const p of pts) {
    if (Number.isNaN(p.v)) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    pen = true;
  }
  const last = [...pts].reverse().find((p) => !Number.isNaN(p.v));
  const area = pts.filter((p) => !Number.isNaN(p.v));
  const fill = area.length > 1 ? `M${area[0].x},${H} ${area.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} L${area[area.length - 1].x},${H}Z` : '';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      {target !== undefined && (
        <line x1={0} x2={W} y1={pad + (1 - target) * (H - 2 * pad)} y2={pad + (1 - target) * (H - 2 * pad)} stroke="var(--axis)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      )}
      {fill && <path d={fill} fill={color} opacity={0.1} />}
      <path d={d} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      {last && <circle cx={last.x} cy={last.y} r={3.5} fill={color} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** Share of learners at each level, as one stacked bar. */
export function Dist({ levels }: { levels: RubricLevel[] }) {
  const n = levels.length || 1;
  return (
    <div className="dist" role="img" aria-label="Spread of levels">
      {([4, 3, 2, 1] as RubricLevel[]).map((l) => {
        const k = levels.filter((x) => x === l).length;
        return k ? <i key={l} className={`lv-${l}`} style={{ width: `${(k / n) * 100}%` }} title={`${levelCode(l)}: ${k}`} /> : null;
      })}
    </div>
  );
}

/** Jacaranda blossom cluster, decorative. */
export function Petals({ className }: { className?: string }) {
  const p = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    const r = 70 + (i % 3) * 22;
    return { x: 130 + Math.cos(a) * r, y: 130 + Math.sin(a) * r, s: 18 + (i % 4) * 6, rot: (i * 47) % 360 };
  });
  return (
    <svg className={className} viewBox="0 0 260 260" aria-hidden>
      {p.map((q, i) => (
        <g key={i} transform={`translate(${q.x} ${q.y}) rotate(${q.rot})`}>
          {[0, 72, 144, 216, 288].map((r) => (
            <ellipse key={r} rx={q.s * 0.32} ry={q.s * 0.6} cy={-q.s * 0.45} transform={`rotate(${r})`} fill="#c9b6ff" />
          ))}
          <circle r={q.s * 0.18} fill="#ffd27a" />
        </g>
      ))}
    </svg>
  );
}
