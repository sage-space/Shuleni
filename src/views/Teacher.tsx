// Teacher flow, built for a basic Android phone: log a lesson → run a
// 3–5 item post-lesson check (or tap rubric levels) → see who needs support.

import { useMemo, useState } from 'react';
import { AREA_NAMES, CURRICULUM, curriculumKey, LEVELS, strandName, subStrand } from '../data/cbc';
import { actions, useDb } from '../data/store';
import { isoDate, scoreToLevel } from '../data/seed';
import type { CheckMode, LearningAreaKey, RubricLevel } from '../data/types';
import { fmtDate, go, LevelBadge, WarnPill } from '../components/ui';
import { checkFor, classLabel, currentWeek, gradeOf, learnerFlags, learnerName, nextSubStrand, pct, share, subName } from '../lib/metrics';
import { ACTION_NAMES } from './Dashboard';

export function TeacherPicker() {
  const db = useDb();
  return (
    <div className="phone">
      <h1 style={{ marginBottom: 4 }}>Teacher app</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Demo sign-in: choose a teacher. In the pilot, each teacher sees only their own classes.
      </p>
      <div className="stack">
        {db.teachers.map((t) => {
          const as = db.assignments.filter((a) => a.teacherId === t.id);
          return (
            <a key={t.id} className="tile-link" href={`#/teacher/${t.id}`}>
              <div className="card">
                <b>{t.name}</b>
                <div className="muted small">{as.map((a) => `${classLabel(db, a.classId)} ${AREA_NAMES[a.area]}`).join(' · ')}</div>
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

  return (
    <div className="phone">
      <a href="#/teacher" className="small">
        ← Switch teacher
      </a>
      <h1 style={{ margin: '4px 0 2px' }}>Habari, {t.name.split(' ')[0]}</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Week {wk} of {db.term.weeks}
      </p>
      <div className="stack">
        {as.map((a) => {
          const next = nextSubStrand(db, a.classId, a.area);
          const lessons = db.lessons.filter((l) => l.classId === a.classId && l.area === a.area).slice(-4).reverse();
          const mine = flags.filter((f) => f.classId === a.classId && f.area === a.area);
          const due = db.interventions.filter((iv) => iv.classId === a.classId && iv.area === a.area && !iv.followUp);
          return (
            <div className="card" key={a.classId + a.area}>
              <h2>
                {classLabel(db, a.classId)} · {AREA_NAMES[a.area]}
              </h2>
              {next && (
                <p className="small" style={{ margin: '6px 0 12px' }}>
                  Next in the scheme: <b>{next.name}</b> (planned week {next.plannedWeek})
                  {next.plannedWeek < wk && (
                    <>
                      {' '}
                      <WarnPill>behind plan</WarnPill>
                    </>
                  )}
                </p>
              )}
              <a className="btn primary big" href={`#/teacher/${teacherId}/log/${a.classId}/${a.area}`}>
                Log a lesson and check
              </a>

              {due.length > 0 && (
                <>
                  <div className="group-title" style={{ marginTop: 16 }}>
                    Follow-up checks due
                  </div>
                  <ul className="list">
                    {due.map((iv) => (
                      <li key={iv.id}>
                        <span className="grow">
                          {subName(iv.subStrandId)}
                          <div className="muted small">
                            {ACTION_NAMES[iv.action]} · {iv.learnerIds.length} learners
                          </div>
                        </span>
                        <a className="btn" href={`#/teacher/${teacherId}/followup/${iv.id}`}>
                          Record
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <div className="group-title" style={{ marginTop: 16 }}>
                Recent lessons
              </div>
              <ul className="list">
                {lessons.map((l) => {
                  const c = checkFor(db, l.id);
                  return (
                    <li key={l.id}>
                      <span className="grow">
                        {subName(l.subStrandId)}
                        <div className="muted small">{fmtDate(l.date)}</div>
                      </span>
                      {c ? (
                        <span className="num small" style={{ fontWeight: 600 }}>
                          {pct(share(Object.values(c.levels)))} at ME+
                        </span>
                      ) : (
                        <a className="btn" href={`#/teacher/${teacherId}/check/${l.id}`}>
                          Run check
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>

              {mine.length > 0 && (
                <>
                  <div className="group-title" style={{ marginTop: 16 }}>
                    Learners who need support ({mine.length})
                  </div>
                  <ul className="list">
                    {mine.slice(0, 8).map((f) => (
                      <li key={f.learner.id}>
                        <span className="grow small">
                          {f.learner.name}
                          <div className="muted">{subName(f.focusSubId)}</div>
                        </span>
                        <span className="dots">
                          {f.recent.map((r, i) => (
                            <LevelBadge key={i} level={r.level} w={26} h={22} />
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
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
        <h1 style={{ margin: '4px 0 12px' }}>Check saved</h1>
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
