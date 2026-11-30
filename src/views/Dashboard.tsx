import { useMemo, useState } from 'react';
import { AREA_NAMES, levelCode, strandName } from '../data/cbc';
import { actions, useDb } from '../data/store';
import type { ActionType, Db, LearningAreaKey, RubricLevel } from '../data/types';
import { fmtDate, GoodPill, LevelBadge, LevelLegend, SeqLegend, seqStyle, useTip, WarnPill } from '../components/ui';
import { TrendChart } from '../components/TrendChart';
import {
  checkFor,
  classLabel,
  coverage,
  currentWeek,
  latestLevels,
  learnerFlags,
  pct,
  share,
  subName,
  teacherName,
  teachingSummaries,
  weeklyTrend,
  type LearnerFlag,
} from '../lib/metrics';

export const ACTION_NAMES: Record<ActionType, string> = {
  reteach: 'Small-group re-teach',
  peer: 'Peer support',
  specialist: 'Specialist content',
  parent: 'Parent follow-up',
};

export function Dashboard() {
  const db = useDb();
  const wk = currentWeek(db);
  const summaries = useMemo(() => teachingSummaries(db), [db]);
  const flags = useMemo(() => learnerFlags(db), [db]);

  // KPI: the two most recent weeks with any lessons, vs the two before.
  const span = (from: number, to: number) => {
    const ls = db.lessons.filter((l) => l.week >= from && l.week <= to);
    const lv = ls.flatMap((l) => Object.values(checkFor(db, l.id)?.levels ?? {}));
    return { lessons: ls.length, checked: ls.filter((l) => checkFor(db, l.id)).length, share: share(lv) };
  };
  const lastFull = wk - 1;
  const recent = span(lastFull - 1, wk);
  const prior = span(lastFull - 3, lastFull - 2);
  const delta = Math.round((recent.share - prior.share) * 100);
  const due = summaries.reduce((s, x) => s + x.coverageDue, 0);
  const done = summaries.reduce((s, x) => s + x.coverageDone, 0);
  const needSupport = summaries.filter((s) => s.reasons.length).length;
  const openFlags = flags.filter((f) => !f.inIntervention);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{db.schools[0].name}: teaching and learning</h1>
          <p className="muted">
            {db.term.label} · Week {wk} of {db.term.weeks} · Grades 4–6 · Mathematics and English
          </p>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi">
          <div className="label">Learners at ME or above</div>
          <div className="value">{pct(recent.share)}</div>
          <div className="sub">
            Post-lesson checks, weeks {lastFull - 1}–{wk} ·{' '}
            {Number.isNaN(delta) ? '' : `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} pts vs previous 2 weeks`}
          </div>
        </div>
        <div className="kpi">
          <div className="label">Lessons followed by a check</div>
          <div className="value">{pct(recent.lessons ? recent.checked / recent.lessons : NaN)}</div>
          <div className="sub">
            {recent.checked} of {recent.lessons} lessons logged in weeks {lastFull - 1}–{wk}
          </div>
        </div>
        <div className="kpi">
          <div className="label">Scheme of work covered to date</div>
          <div className="value">{pct(due ? done / due : NaN)}</div>
          <div className="sub">
            {done} of {due} sub-strands due before week {wk}
          </div>
        </div>
        <div className="kpi">
          <div className="label">Learners to intervene with</div>
          <div className="value">{openFlags.length}</div>
          <div className="sub">
            {flags.length - openFlags.length} more already in an intervention · {needSupport} classes where support is suggested
          </div>
        </div>
      </div>

      <div className="stack">
        <TeachingHeatmap db={db} wk={wk} summaries={summaries} />
        <div className="grid grid-2">
          <div className="card">
            <div className="card-head">
              <div>
                <h2>Trend: learners at ME or above</h2>
                <p className="muted small">All post-lesson checks, school-wide, by week</p>
              </div>
            </div>
            <TrendChart
              weeks={db.term.weeks}
              currentWeek={wk}
              series={[
                { name: AREA_NAMES.math, color: 'var(--series-1)', values: weeklyTrend(db, 'math') },
                { name: AREA_NAMES.eng, color: 'var(--series-2)', values: weeklyTrend(db, 'eng') },
              ]}
            />
          </div>
          <InterventionSummary db={db} />
        </div>
        <CoverageGrid db={db} wk={wk} />
        <FlagList db={db} flags={flags} />
      </div>
    </>
  );
}

// ---------- Teaching heatmap ----------

function TeachingHeatmap({ db, wk, summaries }: { db: Db; wk: number; summaries: ReturnType<typeof teachingSummaries> }) {
  const tip = useTip();
  const weeks = Array.from({ length: wk }, (_, i) => i + 1);
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>How teaching is landing, class by class</h2>
          <p className="muted small">Share of learners at ME or above in the checks run after each week's lessons.</p>
        </div>
        <div className="legend">
          <SeqLegend label="at ME+" />
          <span>
            <span className="sw" style={{ background: 'var(--lv-none)' }} />
            No check
          </span>
        </div>
      </div>
      <div className="scroll-x">
        <table className="heat">
          <thead>
            <tr>
              <th>Class · learning area</th>
              {weeks.map((w) => (
                <th key={w} className="c">
                  W{w}
                </th>
              ))}
              <th className="c">Coverage</th>
              <th className="c">Checks</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((s) => {
              const { classId, area, teacherId } = s.assignment;
              return (
                <tr key={classId + area}>
                  <td className="rowhead">
                    <a href={`#/class/${classId}/${area}`}>
                      Grade {s.grade} {AREA_NAMES[area]}
                    </a>
                    <div className="muted small">{teacherName(db, teacherId)}</div>
                  </td>
                  {weeks.map((w) => {
                    const v = s.weekly[w - 1];
                    const lessons = db.lessons.filter((l) => l.classId === classId && l.area === area && l.week === w);
                    const subs = [...new Set(lessons.map((l) => subName(l.subStrandId)))].join(', ');
                    return (
                      <td key={w}>
                        <div
                          className={`hcell ${Number.isNaN(v) ? 'empty' : ''}`}
                          style={seqStyle(v)}
                          {...tip(
                            <>
                              <b>
                                Grade {s.grade} {AREA_NAMES[area]} · week {w}
                              </b>
                              {lessons.length ? `${lessons.length} lessons: ${subs}` : 'No lessons logged'}
                              <br />
                              {Number.isNaN(v) ? 'No post-lesson check' : `${pct(v)} of learners at ME or above`}
                            </>,
                          )}
                        >
                          {Number.isNaN(v) ? '–' : Math.round(v * 100)}
                        </div>
                      </td>
                    );
                  })}
                  <td className="num" style={{ textAlign: 'center' }}>
                    {s.coverageDone}/{s.coverageDue}
                  </td>
                  <td className="num" style={{ textAlign: 'center' }}>
                    {pct(s.checkRate)}
                  </td>
                  <td>
                    {s.reasons.length ? (
                      <span {...tip(<>{s.reasons.map((r) => <div key={r}>• {r}</div>)}</>)}>
                        <WarnPill>Support suggested</WarnPill>
                      </span>
                    ) : (
                      <GoodPill>On track</GoodPill>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <SupportReasons db={db} summaries={summaries} />
    </div>
  );
}

function SupportReasons({ db, summaries }: { db: Db; summaries: ReturnType<typeof teachingSummaries> }) {
  const flagged = summaries.filter((s) => s.reasons.length);
  if (!flagged.length) return null;
  return (
    <div style={{ marginTop: 12, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
      <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>
        Where a conversation or a hand would help
      </div>
      {flagged.map((s) => (
        <div key={s.assignment.classId + s.assignment.area} style={{ marginBottom: 6 }}>
          <span className="small">
            <b>
              Grade {s.grade} {AREA_NAMES[s.assignment.area]}
            </b>{' '}
            ({teacherName(db, s.assignment.teacherId)}):
          </span>
          {s.reasons.map((r) => (
            <div key={r} className="reason">
              <span aria-hidden>▲</span>
              {r}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ---------- Coverage grid ----------

function CoverageGrid({ db, wk }: { db: Db; wk: number }) {
  const tip = useTip();
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Curriculum coverage against the scheme of work</h2>
          <p className="muted small">One cell per sub-strand, in scheme order. The number is % ME+ on its latest post-lesson check.</p>
        </div>
        <div className="legend">
          <SeqLegend label="at ME+" />
          <span>
            <span className="sw" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }} />
            Taught, no check
          </span>
          <span>
            <span
              className="sw"
              style={{ border: '2px solid var(--warn)', background: 'repeating-linear-gradient(45deg, var(--warn-bg), var(--warn-bg) 3px, transparent 3px, transparent 6px)' }}
            />
            ▲ Behind schedule
          </span>
          <span>
            <span className="sw" style={{ border: '1px dashed var(--axis)' }} />
            Upcoming
          </span>
        </div>
      </div>
      <div className="scroll-x">
        <div style={{ minWidth: 640 }}>
          {db.assignments.map((a) => {
            const cells = coverage(db, a.classId, a.area);
            const grade = db.classes.find((c) => c.id === a.classId)!.grade;
            return (
              <div key={a.classId + a.area} style={{ display: 'grid', gridTemplateColumns: '170px 1fr', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                <div className="rowhead">
                  <a href={`#/class/${a.classId}/${a.area}`}>
                    Grade {grade} {AREA_NAMES[a.area]}
                  </a>
                </div>
                <div className="cov">
                  {cells.map((c) => {
                    const cls = c.status === 'taught' ? (c.checked ? '' : 'nocheck') : c.status;
                    const statusText =
                      c.status === 'taught'
                        ? `Taught in ${c.lessons} lesson${c.lessons > 1 ? 's' : ''}` + (c.checked ? ` · ${pct(c.latestShare)} at ME+ on latest check` : ' · no check run')
                        : c.status === 'behind'
                          ? `▲ Planned for week ${c.sub.plannedWeek}, not yet taught`
                          : c.status === 'thisWeek'
                            ? 'Planned for this week'
                            : `Planned for week ${c.sub.plannedWeek}`;
                    return (
                      <div
                        key={c.sub.id}
                        className={`chip ${cls}`}
                        style={c.status === 'taught' && c.checked ? seqStyle(c.latestShare) : undefined}
                        {...tip(
                          <>
                            <b>
                              {c.sub.code} {c.sub.name}
                            </b>
                            {strandName(a.area, c.sub.strandCode)} · planned week {c.sub.plannedWeek}
                            <br />
                            {statusText}
                          </>,
                        )}
                      >
                        <span>{c.sub.code}</span>
                        <b>{c.status === 'taught' ? (c.checked ? Math.round(c.latestShare * 100) : '✓') : c.status === 'behind' ? '▲' : ''}</b>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', gap: 8 }}>
            <div />
            <div className="cov muted small">
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} style={{ textAlign: 'center', fontWeight: i + 1 === wk ? 700 : 400 }}>
                  W{i + 1}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Learners to intervene ----------

function FlagList({ db, flags }: { db: Db; flags: LearnerFlag[] }) {
  const groups = db.assignments
    .map((a) => ({ a, items: flags.filter((f) => f.classId === a.classId && f.area === a.area) }))
    .filter((g) => g.items.length);
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Learners to intervene with</h2>
          <p className="muted small">
            At AE or BE on at least 2 of their class's last 3 post-lesson checks, with at least one BE. Tick learners and log an action.
          </p>
        </div>
        <LevelLegend />
      </div>
      <div className="grid grid-2">
        {groups.map((g) => (
          <FlagGroup key={g.a.classId + g.a.area} db={db} classId={g.a.classId} area={g.a.area} items={g.items} />
        ))}
      </div>
    </div>
  );
}

function FlagGroup({ db, classId, area, items }: { db: Db; classId: string; area: LearningAreaKey; items: LearnerFlag[] }) {
  const open = items.filter((i) => !i.inIntervention);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<ActionType>('reteach');
  const [logged, setLogged] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const LIMIT = 6;
  // Default focus: the sub-strand most selected learners struggled with.
  const focusCounts: Record<string, number> = {};
  for (const i of open.filter((i) => sel.has(i.learner.id))) focusCounts[i.focusSubId] = (focusCounts[i.focusSubId] ?? 0) + 1;
  const focus = Object.entries(focusCounts).sort((a, b) => b[1] - a[1])[0]?.[0];

  const log = () => {
    if (!focus) return;
    const base = latestLevels(db, classId, focus);
    const ids = [...sel];
    actions.logIntervention({
      classId,
      area,
      subStrandId: focus,
      learnerIds: ids,
      action,
      baseline: Object.fromEntries(ids.filter((id) => base[id]).map((id) => [id, base[id]])) as Record<string, RubricLevel>,
    });
    setLogged(`${ACTION_NAMES[action]} logged for ${ids.length} learners on ${subName(focus)}.`);
    setSel(new Set());
  };

  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 12 }}>
      <div className="row" style={{ marginBottom: 4 }}>
        <h3>
          {classLabel(db, classId)} · {AREA_NAMES[area]}
        </h3>
        <span className="spacer" />
        <a className="small" href={`#/class/${classId}/${area}`}>
          Class view →
        </a>
      </div>
      <ul className="list">
        {(all ? items : items.slice(0, LIMIT)).map((f) => (
          <li key={f.learner.id}>
            {!f.inIntervention ? (
              <input
                type="checkbox"
                aria-label={`Select ${f.learner.name}`}
                checked={sel.has(f.learner.id)}
                onChange={(e) => {
                  const n = new Set(sel);
                  e.target.checked ? n.add(f.learner.id) : n.delete(f.learner.id);
                  setSel(n);
                }}
                style={{ width: 20, height: 20 }}
              />
            ) : (
              <span style={{ width: 20 }} />
            )}
            <span className="grow">
              {f.learner.name}
              <div className="muted small">Weakest recently: {subName(f.focusSubId)}</div>
            </span>
            <span className="dots" title={f.recent.map((r) => `${subName(r.subStrandId)} (${fmtDate(r.date)}): ${levelCode(r.level)}`).join('\n')}>
              {f.recent.map((r, i) => (
                <LevelBadge key={i} level={r.level} w={26} h={22} />
              ))}
            </span>
            {f.inIntervention && <span className="pill neutral">In intervention</span>}
          </li>
        ))}
      </ul>
      {items.length > LIMIT && (
        <button className="linkbtn small" style={{ color: 'var(--accent)', margin: '4px 0' }} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${items.length}`}
        </button>
      )}
      {open.length > 0 && (
        <div className="row" style={{ marginTop: 8 }}>
          <select value={action} onChange={(e) => setAction(e.target.value as ActionType)} style={{ minHeight: 40, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)', padding: '0 8px' }}>
            {Object.entries(ACTION_NAMES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="btn primary" disabled={!sel.size} onClick={log}>
            Log action{sel.size ? ` for ${sel.size}` : ''}
          </button>
        </div>
      )}
      {logged && <p className="small" style={{ color: 'var(--good-ink)' }}>✓ {logged} The follow-up check now shows in the teacher's app.</p>}
    </div>
  );
}

// ---------- Interventions summary ----------

export function interventionOutcome(iv: Db['interventions'][number]) {
  if (!iv.followUp) return null;
  const ids = iv.learnerIds.filter((id) => iv.followUp![id] !== undefined);
  const improved = ids.filter((id) => (iv.followUp![id] ?? 0) > (iv.baseline[id] ?? 0)).length;
  const meeting = ids.filter((id) => (iv.followUp![id] ?? 0) >= 3).length;
  return { n: ids.length, improved, meeting };
}

function InterventionSummary({ db }: { db: Db }) {
  const ivs = [...db.interventions].reverse();
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Interventions: did they work?</h2>
          <p className="muted small">Gap flagged → action logged → follow-up check on the same sub-strand.</p>
        </div>
        <a className="small" href="#/interventions">
          All interventions →
        </a>
      </div>
      <ul className="list">
        {ivs.slice(0, 5).map((iv) => {
          const o = interventionOutcome(iv);
          return (
            <li key={iv.id}>
              <span className="grow">
                <b>{subName(iv.subStrandId)}</b> · {classLabel(db, iv.classId)} {AREA_NAMES[iv.area]}
                <div className="muted small">
                  {ACTION_NAMES[iv.action]} · {iv.learnerIds.length} learners · week {iv.week}
                </div>
              </span>
              {o ? (
                <span style={{ textAlign: 'right' }}>
                  <span className="num" style={{ fontWeight: 650 }}>
                    {o.improved}/{o.n} improved
                  </span>
                  <div className="muted small">{o.meeting} now at ME+</div>
                </span>
              ) : (
                <span className="pill neutral">Awaiting follow-up check</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
