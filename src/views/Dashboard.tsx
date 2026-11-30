import { useMemo, useState } from 'react';
import { AREA_NAMES, levelCode, strandName } from '../data/cbc';
import { actions, useDb } from '../data/store';
import type { ActionType, Db, LearningAreaKey, RubricLevel } from '../data/types';
import { fmtDate, GoodPill, LevelBadge, LevelLegend, Petals, Ring, SeqLegend, seqStyle, Spark, useTip, WarnPill } from '../components/ui';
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
  TARGET_SHARE,
  teacherName,
  teachingSummaries,
  weeklyTrend,
  type LearnerFlag,
  type TeachingSummary,
} from '../lib/metrics';
import { evaluate, solve } from '../lib/routing';

export const ACTION_NAMES: Record<ActionType, string> = {
  reteach: 'Small-group re-teach',
  peer: 'Peer support',
  specialist: 'Specialist content',
  parent: 'Parent follow-up',
};

const first = (name: string) => name.split(' ')[0];
const kesK = (n: number) => `KES ${Math.round(n / 1000).toLocaleString('en-KE')}k`;

interface Decision {
  kind: 'need' | 'win' | 'money';
  tag: string;
  title: string;
  fig?: string;
  figNote?: string;
  body: string;
  href: string;
  cta: string;
}

/** Turn the numbers into the few things an owner should do this week. */
function decisions(db: Db, sums: TeachingSummary[], schoolShare: number, wk: number): Decision[] {
  const out: Decision[] = [];
  const label = (s: TeachingSummary) => `Grade ${s.grade} ${AREA_NAMES[s.assignment.area]}`;
  const best = (area: LearningAreaKey) =>
    [...sums].filter((s) => s.assignment.area === area && !s.reasons.length).sort((a, b) => b.recentShare - a.recentShare)[0];

  for (const s of [...sums].sort((a, b) => a.recentShare - b.recentShare)) {
    const t = teacherName(db, s.assignment.teacherId);
    const href = `#/class/${s.assignment.classId}/${s.assignment.area}`;
    if (s.recentShare < 0.55) {
      const mentor = best(s.assignment.area);
      out.push({
        kind: 'need',
        tag: 'Learning at risk',
        title: `Back ${first(t)} in ${label(s)}`,
        fig: pct(s.recentShare),
        figNote: `keeping up · school ${pct(schoolShare)}`,
        body: mentor
          ? `Lessons are being taught on time, but too few learners are getting them. Pair ${first(t)} with ${teacherName(db, mentor.assignment.teacherId)} (Grade ${mentor.grade}, ${pct(mentor.recentShare)}) for one lesson observation this week.`
          : `Lessons are on time, but too few learners are getting them. A lesson observation and a short coaching chat this week.`,
        href,
        cta: 'See who is struggling →',
      });
    } else if (s.coverageDue && s.coverageDone / s.coverageDue < 0.8) {
      const left = db.term.weeks - wk + 1;
      out.push({
        kind: 'need',
        tag: 'Exam readiness',
        title: `${label(s)} is ${s.coverageDue - s.coverageDone} topics behind`,
        fig: `${left} wks`,
        figNote: 'left before end-of-term exams',
        body: `Learners are doing well on what has been taught (${pct(s.recentShare)} keeping up), so this is about pace, not quality. Agree a catch-up plan with ${first(t)} before parents see it in the report card.`,
        href,
        cta: 'See the scheme of work →',
      });
    } else if (s.checkRate < 0.7) {
      out.push({
        kind: 'need',
        tag: 'Blind spot',
        title: `You can't see ${label(s)} clearly yet`,
        fig: pct(s.checkRate),
        figNote: 'of lessons followed by a check',
        body: `Results look fine where we can see them. A 2-minute check after every lesson from ${first(t)} closes the gap so nothing surprises you at exams.`,
        href,
        cta: 'Open the class →',
      });
    }
  }

  const t = db.transport;
  const cur = evaluate(t, t.currentRoutes);
  const opt = evaluate(t, solve(t).routes);
  const saving = (cur.costPerDay - opt.costPerDay) * t.settings.schoolDaysPerTerm;
  if (saving > 1000) {
    out.push({
      kind: 'money',
      tag: 'Money on the table',
      title: 'Approve leaner bus routes',
      fig: kesK(saving),
      figNote: 'saved this term',
      body: `Same children, same school bell: ${Math.round(cur.kmPerDay - opt.kmPerDay)} km less driving a day, ${cur.vehiclesUsed - opt.vehiclesUsed} vehicle freed, and the longest ride falls from ${Math.round(cur.maxRideMin)} to ${Math.round(opt.maxRideMin)} minutes.`,
      href: '#/transport',
      cta: 'Review the new routes →',
    });
  }

  const star = [...sums].filter((s) => !s.reasons.length).sort((a, b) => b.recentShare - a.recentShare)[0];
  if (star) {
    out.push({
      kind: 'win',
      tag: 'Recognise',
      title: `Thank ${teacherName(db, star.assignment.teacherId)}`,
      fig: pct(star.recentShare),
      figNote: `keeping up in ${label(star)}`,
      body: `Your strongest class this term, with a check after ${pct(star.checkRate)} of lessons. A word at the staff meeting costs nothing and keeps great teachers.`,
      href: `#/class/${star.assignment.classId}/${star.assignment.area}`,
      cta: 'See the class →',
    });
  }
  const rank = { 'Learning at risk': 0, 'Exam readiness': 1, 'Blind spot': 2 } as Record<string, number>;
  const needs = out.filter((d) => d.kind === 'need').sort((a, b) => (rank[a.tag] ?? 9) - (rank[b.tag] ?? 9));
  return [...needs, ...out.filter((d) => d.kind !== 'need')];
}

export function Dashboard() {
  const db = useDb();
  const wk = currentWeek(db);
  const summaries = useMemo(() => teachingSummaries(db), [db]);
  const flags = useMemo(() => learnerFlags(db), [db]);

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
  const onTrack = summaries.filter((s) => !s.reasons.length).length;
  const openFlags = flags.filter((f) => !f.inIntervention);
  const ds = useMemo(() => decisions(db, summaries, recent.share, wk), [db, summaries, recent.share, wk]);
  const needs = ds.filter((d) => d.kind === 'need').length;
  const learners = db.learners.length;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <section className="hero">
        <Petals className="petals" />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="eyebrow">
            {greet} · Week {wk} of {db.term.weeks}, {db.term.label.replace(' (sample)', '')}
          </div>
          <h1>
            {onTrack} of {summaries.length} classes are on track.{' '}
            {needs ? (
              <em>
                {needs} need{needs === 1 ? 's' : ''} you this week.
              </em>
            ) : (
              <em>Nothing needs you this week.</em>
            )}
          </h1>
          <p className="lead">
            Here is your school in one view: what was taught, how many children understood it, and where to step in, from checks
            teachers ran minutes after each lesson.
          </p>
          <div className="hero-stats">
            <div className="hstat">
              <div className="v">{pct(due ? done / due : NaN)}</div>
              <div className="l">of planned topics taught on time</div>
            </div>
            <div className="hstat">
              <div className="v">{openFlags.length}</div>
              <div className="l">
                children to catch now · {flags.length - openFlags.length} already getting help
              </div>
            </div>
            <div className="hstat">
              <div className="v">{pct(recent.lessons ? recent.checked / recent.lessons : NaN)}</div>
              <div className="l">of lessons checked: how clearly you can see</div>
            </div>
          </div>
        </div>
        <div className="pulse">
          <Ring value={recent.share} size={190} stroke={16} label={pct(recent.share)} sub="keeping up" />
          <div className="cap">
            <b style={{ color: '#fff' }}>
              {Number.isNaN(delta) ? '' : `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} pt${Math.abs(delta) === 1 ? '' : 's'}`}
            </b>{' '}
            vs the 2 weeks before. Learners meeting or exceeding expectations across {learners} children, Grades 4–6.
          </div>
        </div>
      </section>

      <div className="section">
        <div className="section-head">
          <div>
            <h2>This week's decisions</h2>
            <p>The few things only you can move. Everything else is in hand.</p>
          </div>
        </div>
        <div className="decisions">
          {ds.map((d) => (
            <div key={d.title} className={`card decision ${d.kind === 'need' ? 'third' : 'half'}`}>
              <span className={`tag ${d.kind}`}>
                <span aria-hidden>{d.kind === 'need' ? '▲' : d.kind === 'win' ? '★' : 'KES'}</span>
                {d.tag}
              </span>
              <h3>{d.title}</h3>
              {d.fig && (
                <div className="fig">
                  {d.fig}
                  <small>{d.figNote}</small>
                </div>
              )}
              <p>{d.body}</p>
              <a className="go" href={d.href}>
                {d.cta}
              </a>
            </div>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <div>
            <h2>Your teachers, strongest first</h2>
            <p>Who is moving learners most this term: share keeping up after lessons, topics on time, lessons checked. Dashed line: your {pct(TARGET_SHARE)} standard.</p>
          </div>
        </div>
        <div className="grid grid-3">
          {[...summaries].sort((a, b) => b.recentShare - a.recentShare).map((s) => (
            <ClassCard key={s.assignment.classId + s.assignment.area} db={db} s={s} />
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <div>
            <h2>The evidence</h2>
            <p>Week by week, topic by topic. Hover or tap any cell for the detail.</p>
          </div>
        </div>
        <div className="stack">
          <TeachingHeatmap db={db} wk={wk} summaries={summaries} />
          <div className="grid grid-2">
            <div className="card">
              <div className="card-head">
                <div>
                  <h2>Is the school improving?</h2>
                  <p className="muted small">Learners keeping up after lessons, whole school, by week</p>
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
      </div>
    </>
  );
}

function ClassCard({ db, s }: { db: Db; s: TeachingSummary }) {
  const { classId, area, teacherId } = s.assignment;
  const color = s.reasons.length ? 'var(--warn)' : 'var(--brand)';
  return (
    <a className="card classcard" href={`#/class/${classId}/${area}`}>
      <div className="top">
        <div>
          <h3>
            Grade {s.grade} {AREA_NAMES[area]}
          </h3>
          <div className="muted small">{teacherName(db, teacherId)}</div>
        </div>
        {s.reasons.length ? <WarnPill>Needs support</WarnPill> : <GoodPill>On track</GoodPill>}
      </div>
      <div className="big">
        {pct(s.recentShare)}
        <small>keeping up</small>
      </div>
      <Spark values={s.weekly.slice(0, currentWeek(db))} color={color} target={TARGET_SHARE} height={46} />
      <div className="meta">
        <span>
          <b>
            {s.coverageDone}/{s.coverageDue}
          </b>
          topics on time
        </span>
        <span>
          <b>{pct(s.checkRate)}</b>
          lessons checked
        </span>
      </div>
      {s.reasons[0] && <div className="reason">{s.reasons[0]}</div>}
    </a>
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
          <h2>Week by week, class by class</h2>
          <p className="muted small">Each cell is the share of learners who understood that week's lessons, from the check run straight after.</p>
        </div>
        <div className="legend">
          <SeqLegend label="keeping up" />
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
                              {Number.isNaN(v) ? 'No post-lesson check' : `${pct(v)} of learners keeping up (ME or EE)`}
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
          <h2>Are we on schedule for exams?</h2>
          <p className="muted small">Every topic in this term's scheme of work, in order. The number is how many learners understood it.</p>
        </div>
        <div className="legend">
          <SeqLegend label="keeping up" />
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
                        ? `Taught in ${c.lessons} lesson${c.lessons > 1 ? 's' : ''}` + (c.checked ? ` · ${pct(c.latestShare)} understood it` : ' · no check run')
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
          <h2>Children to catch now</h2>
          <p className="muted small">
            They struggled in at least 2 of their last 3 lessons. Tick the ones to help and choose how: the teacher sees it on their phone.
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
          <h2>Extra help: is it working?</h2>
          <p className="muted small">Every child who got help, checked again on the same topic.</p>
        </div>
        <a className="small" href="#/interventions">
          All extra help →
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
                  <div className="muted small">{o.meeting} now keeping up</div>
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
