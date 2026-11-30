import { useMemo, useState } from 'react';
import { AREA_NAMES, CURRICULUM, curriculumKey, LEVELS, strandName, subStrand } from '../data/cbc';
import { actions, useDb } from '../data/store';
import { isoDate, scoreToLevel } from '../data/seed';
import type { CheckMode, LearningAreaKey, RubricLevel } from '../data/types';
import { Dist, fmtDate, go, LevelBadge, Petals, Ring, WarnPill } from '../components/ui';
import { checkFor, classLabel, currentWeek, gradeOf, learnerFlags, learnerName, nextSubStrand, pct, share, subName } from '../lib/metrics';
import { ACTION_NAMES } from './Dashboard';

const initials = (n: string) => n.split(' ').map((x) => x[0]).join('');
const first = (n: string) => n.split(' ')[0];

const IDEAS: Record<LearningAreaKey, string> = {
  math: 'Ten minutes in a small group with real objects (bottle tops, fraction strips, a ruler) usually unlocks it.',
  eng: 'Read the passage aloud together, then three questions in pairs. Confidence first, then accuracy.',
};

export function TeacherPicker() {
  const db = useDb();
  return (
    <div className="phone">
      <div className="t-hero">
        <Petals className="petals" />
        <div className="eyebrow">Teacher app</div>
        <h1>Who's teaching today?</h1>
        <p>Demo sign-in. In the pilot, each teacher signs in on their own phone and sees only their classes.</p>
      </div>
      <div className="stack" style={{ gap: 10 }}>
        {db.teachers.map((t) => {
          const as = db.assignments.filter((a) => a.teacherId === t.id);
          return (
            <a key={t.id} className="tile-link" href={`#/teacher/${t.id}`}>
              <div className="card row" style={{ padding: 14 }}>
                <span
                  aria-hidden
                  style={{ width: 42, height: 42, borderRadius: 12, background: 'var(--brand-soft)', color: 'var(--brand-text)', display: 'grid', placeItems: 'center', fontWeight: 750 }}
                >
                  {initials(t.name)}
                </span>
                <span className="grow">
                  <b>{t.name}</b>
                  <div className="muted small">{as.map((a) => `${classLabel(db, a.classId)} · ${AREA_NAMES[a.area]}`).join(' · ')}</div>
                </span>
                <span className="muted" aria-hidden>
                  →
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}

export function TeacherHome({ teacherId }: { teacherId: string }) {
  const db = useDb();
  const t = db.teachers.find((x) => x.id === teacherId);
  if (!t) return <p>Teacher not found.</p>;
  const as = db.assignments.filter((a) => a.teacherId === teacherId);
  const flags = learnerFlags(db);
  const wk = currentWeek(db);
  const hour = new Date().getHours();

  return (
    <div className="phone">
      <a href="#/teacher" className="small">
        ← Switch teacher
      </a>
      <div className="t-hero" style={{ marginTop: 8 }}>
        <Petals className="petals" />
        <div className="eyebrow">
          {hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'} · Week {wk} of {db.term.weeks}
        </div>
        <h1>Habari, {first(t.name)}</h1>
        <p>You teach. Shuleni keeps track. Here's your class at a glance and what to do next.</p>
      </div>

      <div className="stack">
        {as.map((a) => {
          const next = nextSubStrand(db, a.classId, a.area);
          const lessons = db.lessons.filter((l) => l.classId === a.classId && l.area === a.area);
          const checked = lessons.filter((l) => checkFor(db, l.id));
          const last = checked[checked.length - 1];
          const prev = checked[checked.length - 2];
          const lastLv = last ? checkFor(db, last.id)!.levels : {};
          const prevLv = prev ? checkFor(db, prev.id)!.levels : {};
          const lastShare = share(Object.values(lastLv));
          const prevShare = share(Object.values(prevLv));
          const movedUp = Object.keys(lastLv).filter((id) => prevLv[id] !== undefined && lastLv[id] > prevLv[id]);
          const mine = flags.filter((f) => f.classId === a.classId && f.area === a.area && !f.inIntervention);
          const due = db.interventions.filter((iv) => iv.classId === a.classId && iv.area === a.area && !iv.followUp);
          const unchecked = lessons.filter((l) => !checkFor(db, l.id)).slice(-2).reverse();

          return (
            <div key={a.classId + a.area} className="stack">
              {next && (
                <div className="card today">
                  <div className="kicker">
                    Next lesson · {classLabel(db, a.classId)} {AREA_NAMES[a.area]}
                  </div>
                  <h2>{next.name}</h2>
                  <p className="muted small" style={{ marginBottom: 14 }}>
                    {next.code} · {strandName(a.area, next.strandCode)} · planned for week {next.plannedWeek}
                    {next.plannedWeek < wk && (
                      <>
                        {' '}
                        <WarnPill>catching up</WarnPill>
                      </>
                    )}
                  </p>
                  <p style={{ marginBottom: 14 }}>Teach it your way. Straight after, a 2-minute check shows you exactly who got it.</p>
                  <a className="btn primary big" href={`#/teacher/${teacherId}/log/${a.classId}/${a.area}`}>
                    I've taught it: start the check
                  </a>
                </div>
              )}

              {last && (
                <div className="card">
                  <div className="ringrow">
                    <Ring value={lastShare} size={112} stroke={12} track="var(--surface-2)" color="var(--brand)" ink="var(--ink)" label={pct(lastShare)} sub="got it" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="muted small">After your last lesson</div>
                      <h3 style={{ fontSize: 18 }}>{subName(last.subStrandId)}</h3>
                      <div className="muted small" style={{ marginBottom: 8 }}>
                        {fmtDate(last.date)}
                        {!Number.isNaN(prevShare) && (
                          <>
                            {' '}
                            · {pct(lastShare) === pct(prevShare) ? 'same as last lesson' : `${lastShare > prevShare ? '▲ up' : '▼ down'} from ${pct(prevShare)} last lesson`}
                          </>
                        )}
                      </div>
                      <Dist levels={Object.values(lastLv)} />
                      <div className="legend" style={{ marginTop: 6 }}>
                        {LEVELS.map((L) => (
                          <span key={L.level}>
                            <span className={`sw lv-${L.level}`} />
                            {L.code} {Object.values(lastLv).filter((x) => x === L.level).length}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  {movedUp.length > 0 && (
                    <div className="win" style={{ marginTop: 14 }}>
                      <span aria-hidden>★</span>
                      <span>
                        <b>
                          {movedUp.length} learner{movedUp.length > 1 ? 's' : ''} moved up a level
                        </b>{' '}
                        since the lesson before, including {movedUp.slice(0, 3).map((id) => first(learnerName(db, id))).join(', ')}. That's your teaching
                        working.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {mine.length > 0 && (
                <div className="card">
                  <h2>Not yet: {mine.length} learners</h2>
                  <p className="muted small" style={{ margin: '4px 0 6px' }}>
                    They've found the last few lessons hard. {IDEAS[a.area]}
                  </p>
                  <ul className="list">
                    {mine.slice(0, 6).map((f) => (
                      <li key={f.learner.id}>
                        <span className="grow">
                          {f.learner.name}
                          <div className="muted small">Hardest: {subName(f.focusSubId)}</div>
                        </span>
                        <span className="dots">
                          {f.recent.map((r, i) => (
                            <LevelBadge key={i} level={r.level} w={28} h={22} />
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {mine.length > 6 && <p className="muted small">and {mine.length - 6} more</p>}
                </div>
              )}

              {(due.length > 0 || unchecked.length > 0) && (
                <div className="card">
                  <h2>Waiting for you</h2>
                  <ul className="list" style={{ marginTop: 6 }}>
                    {due.map((iv) => (
                      <li key={iv.id}>
                        <span className="grow">
                          Did the extra help work? <b>{subName(iv.subStrandId)}</b>
                          <div className="muted small">
                            {ACTION_NAMES[iv.action]} · {iv.learnerIds.length} learners · 1-minute re-check
                          </div>
                        </span>
                        <a className="btn" href={`#/teacher/${teacherId}/followup/${iv.id}`}>
                          Re-check
                        </a>
                      </li>
                    ))}
                    {unchecked.map((l) => (
                      <li key={l.id}>
                        <span className="grow">
                          {subName(l.subStrandId)}
                          <div className="muted small">{fmtDate(l.date)} · lesson without a check</div>
                        </span>
                        <a className="btn" href={`#/teacher/${teacherId}/check/${l.id}`}>
                          Run check
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LogLesson({ teacherId, classId, area }: { teacherId: string; classId: string; area: LearningAreaKey }) {
  const db = useDb();
  const grade = gradeOf(db, classId);
  const cur = CURRICULUM[curriculumKey(grade, area)];
  const [subId, setSubId] = useState(() => nextSubStrand(db, classId, area)?.id ?? cur.subStrands[0].id);
  const [date, setDate] = useState(isoDate(new Date()));
  const [note, setNote] = useState('');

  const save = () => {
    const lesson = actions.logLesson({ classId, area, teacherId, subStrandId: subId, date, note: note || undefined });
    go(`/teacher/${teacherId}/check/${lesson.id}`);
  };

  return (
    <div className="phone">
      <a href={`#/teacher/${teacherId}`} className="small">
        ← Back
      </a>
      <h1 style={{ margin: '4px 0 12px' }}>Log a lesson</h1>
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>
          {classLabel(db, classId)} · {AREA_NAMES[area]}
        </p>
        <div className="field">
          <label htmlFor="sub">Sub-strand taught</label>
          <select id="sub" value={subId} onChange={(e) => setSubId(e.target.value)}>
            {cur.strands.map((s) => (
              <optgroup key={s.code} label={`${s.code}.0 ${s.name}`}>
                {cur.subStrands
                  .filter((x) => x.strandCode === s.code)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.code} {x.name} (week {x.plannedWeek})
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="date">Date</label>
          <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="note">Note (optional)</label>
          <textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. used bottle tops for counting" />
        </div>
        <button className="btn primary big" onClick={save}>
          Save and start post-lesson check
        </button>
      </div>
    </div>
  );
}

/** Per-learner entry list shared by the post-lesson check and follow-ups. */
function EntryList({
  learnerIds,
  mode,
  items,
  levels,
  scores,
  absent,
  setLevel,
  setScore,
  toggleAbsent,
  baseline,
}: {
  baseline?: Record<string, RubricLevel>;
  learnerIds: string[];
  mode: CheckMode;
  items: number;
  levels: Record<string, RubricLevel>;
  scores: Record<string, number>;
  absent: Set<string>;
  setLevel: (id: string, l: RubricLevel) => void;
  setScore: (id: string, s: number) => void;
  toggleAbsent: (id: string) => void;
}) {
  const db = useDb();
  return (
    <div>
      {learnerIds.map((id) => (
        <div key={id} className={`learner-row ${absent.has(id) ? 'absent' : ''}`}>
          <span className="name small">
            {baseline && (
              <span style={{ marginRight: 6 }} title="Level before the intervention">
                <LevelBadge level={baseline[id]} w={28} h={20} /> →{' '}
              </span>
            )}
            {learnerName(db, id)}
          </span>
          {!absent.has(id) &&
            (mode === 'rubric' ? (
              <span className="lvpick" role="group" aria-label={`Level for ${learnerName(db, id)}`}>
                {LEVELS.map((L) => (
                  <button key={L.level} className={`l${L.level}`} aria-pressed={levels[id] === L.level} onClick={() => setLevel(id, L.level)} title={L.name}>
                    {L.code}
                  </button>
                ))}
              </span>
            ) : (
              <span className="lvpick scorepick" role="group" aria-label={`Score for ${learnerName(db, id)}`}>
                {Array.from({ length: items + 1 }, (_, s) => (
                  <button key={s} className={`l${scoreToLevel(s, items)}`} aria-pressed={scores[id] === s} onClick={() => setScore(id, s)}>
                    {s}
                  </button>
                ))}
              </span>
            ))}
          <button className="absent-btn" aria-pressed={absent.has(id)} onClick={() => toggleAbsent(id)} title="Absent">
            Abs
          </button>
        </div>
      ))}
    </div>
  );
}

function useEntryState(ids: string[]) {
  const [levels, setLevels] = useState<Record<string, RubricLevel>>({});
  const [scores, setScores] = useState<Record<string, number>>({});
  const [absent, setAbsent] = useState<Set<string>>(new Set());
  return {
    levels,
    scores,
    absent,
    setLevel: (id: string, l: RubricLevel) => setLevels((s) => ({ ...s, [id]: l })),
    setScore: (id: string, v: number) => setScores((s) => ({ ...s, [id]: v })),
    toggleAbsent: (id: string) =>
      setAbsent((s) => {
        const n = new Set(s);
        n.has(id) ? n.delete(id) : n.add(id);
        return n;
      }),
    setAll: (l: RubricLevel) => setLevels(Object.fromEntries(ids.map((id) => [id, l]))),
  };
}

export function RunCheck({ teacherId, lessonId }: { teacherId: string; lessonId: string }) {
  const db = useDb();
  const lesson = db.lessons.find((l) => l.id === lessonId);
  const ids = useMemo(() => db.learners.filter((l) => l.classId === lesson?.classId).map((l) => l.id), [db.learners, lesson?.classId]);
  const [mode, setMode] = useState<CheckMode>(lesson?.area === 'math' ? 'score' : 'rubric');
  const items = 5;
  const st = useEntryState(ids);
  const [done, setDone] = useState<Record<string, RubricLevel> | null>(null);
  if (!lesson) return <p>Lesson not found.</p>;

  const present = ids.filter((id) => !st.absent.has(id));
  const result: Record<string, RubricLevel> = {};
  for (const id of present) {
    if (mode === 'rubric' && st.levels[id]) result[id] = st.levels[id];
    if (mode === 'score' && st.scores[id] !== undefined) result[id] = scoreToLevel(st.scores[id], items);
  }
  const entered = Object.keys(result).length;

  const save = () => {
    actions.saveCheck({
      lessonId,
      mode,
      items: mode === 'score' ? items : undefined,
      levels: result,
      scores: mode === 'score' ? Object.fromEntries(present.filter((id) => st.scores[id] !== undefined).map((id) => [id, st.scores[id]])) : undefined,
    });
    setDone(result);
  };

  const sub = subStrand(lesson.subStrandId);

  if (done) {
    const below = Object.entries(done).filter(([, v]) => v <= 2).sort((a, b) => a[1] - b[1]);
    return (
      <div className="phone">
        <h1 style={{ margin: "4px 0 12px" }}>Done. Here is who got it.</h1>
        <div className="card">
          <div className="kpi" style={{ boxShadow: 'none', border: 0, padding: 0 }}>
            <div className="label">{sub.name}: learners at ME or above</div>
            <div className="value">{pct(share(Object.values(done)))}</div>
            <div className="sub">{Object.keys(done).length} learners checked · now on the owner dashboard</div>
          </div>
          {below.length > 0 && (
            <>
              <div className="group-title" style={{ marginTop: 16 }}>
                Below ME on this check ({below.length})
              </div>
              <ul className="list">
                {below.map(([id, v]) => (
                  <li key={id}>
                    <span className="grow small">{learnerName(db, id)}</span>
                    <LevelBadge level={v} />
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="stack" style={{ marginTop: 16, gap: 8 }}>
            <a className="btn primary big" href={`#/teacher/${teacherId}`}>
              Done
            </a>
            <a className="btn big" href="#/">
              See it on the owner dashboard
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="phone">
      <a href={`#/teacher/${teacherId}`} className="small">
        ← Back
      </a>
      <h1 style={{ margin: '4px 0 2px' }}>Post-lesson check</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {classLabel(db, lesson.classId)} · {sub.code} {sub.name} · {strandName(lesson.area, sub.strandCode)} · {fmtDate(lesson.date)}
      </p>
      <div className="card">
        <div className="row" style={{ marginBottom: 8 }}>
          <div className="seg" role="group" aria-label="Entry mode">
            <button aria-pressed={mode === 'score'} onClick={() => setMode('score')}>
              Score out of {items}
            </button>
            <button aria-pressed={mode === 'rubric'} onClick={() => setMode('rubric')}>
              Rubric level
            </button>
          </div>
          {mode === 'rubric' && (
            <button className="btn" onClick={() => st.setAll(3)}>
              Set all to ME
            </button>
          )}
        </div>
        <p className="muted small" style={{ margin: '0 0 8px' }}>
          {mode === 'score'
            ? `Tap each learner's score on the ${items} quick items. 5 = EE, 4 = ME, 2–3 = AE, 0–1 = BE.`
            : 'Tip: tap "Set all to ME", then change only the learners who were above or below.'}
        </p>
        <EntryList learnerIds={ids} mode={mode} items={items} {...st} />
        <div className="sticky-foot">
          <button className="btn primary big" disabled={!entered} onClick={save}>
            Save check ({entered}/{present.length} entered)
          </button>
        </div>
      </div>
    </div>
  );
}

export function FollowUp({ teacherId, interventionId }: { teacherId: string; interventionId: string }) {
  const db = useDb();
  const iv = db.interventions.find((x) => x.id === interventionId);
  const st = useEntryState(iv?.learnerIds ?? []);
  if (!iv) return <p>Intervention not found.</p>;
  const result = Object.fromEntries(iv.learnerIds.filter((id) => !st.absent.has(id) && st.levels[id]).map((id) => [id, st.levels[id]])) as Record<string, RubricLevel>;
  const save = () => {
    actions.recordFollowUp(iv.id, result);
    go('/interventions');
  };
  return (
    <div className="phone">
      <a href={`#/teacher/${teacherId}`} className="small">
        ← Back
      </a>
      <h1 style={{ margin: '4px 0 2px' }}>Follow-up check</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {subName(iv.subStrandId)} · {classLabel(db, iv.classId)} · after {ACTION_NAMES[iv.action].toLowerCase()}
      </p>
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>
          Re-check only the learners in this intervention on the same sub-strand. Each learner's level before the action is shown next to their name.
        </p>
        <EntryList learnerIds={iv.learnerIds} mode="rubric" items={5} baseline={iv.baseline} {...st} />
        <div className="sticky-foot">
          <button className="btn primary big" disabled={!Object.keys(result).length} onClick={save}>
            Save follow-up ({Object.keys(result).length}/{iv.learnerIds.length})
          </button>
        </div>
      </div>
    </div>
  );
}
