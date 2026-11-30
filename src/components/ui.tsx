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

// Sequential blue (light → dark) for "% of learners at ME or above".
const SEQ = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced', '#338ced', '#257de0', '#2370cd', '#1b64be', '#1757ac', '#0f4a96', '#0e3d7e'];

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
