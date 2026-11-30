import { AREA_NAMES, strandName } from '../data/cbc';
import { useDb } from '../data/store';
import type { LearningAreaKey, RubricLevel } from '../data/types';
import { LevelBadge, LevelLegend, seqStyle, useTip } from '../components/ui';
import { levelName } from '../data/cbc';
import { classLabel, coverage, learnerFlags, learnerMatrix, pct, teacherName } from '../lib/metrics';

/** "Where is each learner?": learner × sub-strand, latest post-lesson level. */
export function ClassView({ classId, area }: { classId: string; area: LearningAreaKey }) {
  const db = useDb();
  const tip = useTip();
  const cls = db.classes.find((c) => c.id === classId);
  if (!cls) return <p>Class not found.</p>;
  const a = db.assignments.find((x) => x.classId === classId && x.area === area)!;
  const cells = coverage(db, classId, area);
  const taught = cells.filter((c) => c.status === 'taught');
  const m = learnerMatrix(db, classId, area);
  const flagged = new Set(learnerFlags(db).filter((f) => f.classId === classId && f.area === area).map((f) => f.learner.id));
  const learners = db.learners
    .filter((l) => l.classId === classId)
    .map((l) => {
      const lv = Object.values(m[l.id] ?? {});
      return { l, avg: lv.length ? lv.reduce((s, x) => s + x, 0) / lv.length : 0 };
    })
    .sort((x, y) => x.avg - y.avg);
  const other: LearningAreaKey = area === 'math' ? 'eng' : 'math';

  return (
    <>
      <div className="page-head">
        <div>
          <a href="#/" className="small">
            ← Owner view
          </a>
          <h1>
            {classLabel(db, classId)} · {AREA_NAMES[area]}
          </h1>
          <p className="muted">
            Teacher: {teacherName(db, a.teacherId)} · {learners.length} learners · {taught.length} of {cells.length} sub-strands taught
          </p>
        </div>
        <a className="btn" href={`#/class/${classId}/${other}`}>
          Switch to {AREA_NAMES[other]}
        </a>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Where each learner is</h2>
            <p className="muted small">Latest post-lesson level per sub-strand. Learners needing most support are listed first; ▲ marks learners flagged for intervention.</p>
          </div>
          <LevelLegend />
        </div>
        <div className="scroll-x">
          <table className="heat">
            <thead>
              <tr>
                <th>Learner</th>
                {taught.map((c) => (
                  <th
                    key={c.sub.id}
                    className="c"
                    {...tip(
                      <>
                        <b>
                          {c.sub.code} {c.sub.name}
                        </b>
                        {strandName(area, c.sub.strandCode)}
                        <br />
                        {pct(c.latestShare)} of the class at ME+ on the latest check
                      </>,
                    )}
                  >
                    <div style={{ fontSize: 11 }}>{c.sub.code}</div>
                    <div style={{ fontWeight: 400, maxWidth: 70, overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.sub.name}</div>
                  </th>
                ))}
              </tr>
              <tr>
                <th className="muted small" style={{ fontWeight: 400 }}>
                  Class at ME+
                </th>
                {taught.map((c) => (
                  <th key={c.sub.id}>
                    <div className={`hcell ${c.checked ? '' : 'empty'}`} style={{ ...seqStyle(c.latestShare), height: 24 }}>
                      {c.checked ? pct(c.latestShare) : '–'}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {learners.map(({ l }) => (
                <tr key={l.id}>
                  <td className="rowhead small" style={{ whiteSpace: 'nowrap' }}>
                    {flagged.has(l.id) && (
                      <span style={{ color: 'var(--warn-ink)' }} title="Flagged for intervention">
                        ▲{' '}
                      </span>
                    )}
                    {l.name}
                  </td>
                  {taught.map((c) => {
                    const v = m[l.id]?.[c.sub.id] as RubricLevel | undefined;
                    return (
                      <td key={c.sub.id} style={{ textAlign: 'center' }} {...tip(<><b>{l.name}</b>{c.sub.name}: {v ? levelName(v) : 'no result (absent or not checked)'}</>)}>
                        <LevelBadge level={v} w={44} h={26} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
