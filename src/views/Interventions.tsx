import { AREA_NAMES } from '../data/cbc';
import { useDb } from '../data/store';
import { fmtDate, LevelBadge } from '../components/ui';
import { classLabel, learnerName, subName, teacherName } from '../lib/metrics';
import { ACTION_NAMES, interventionOutcome } from './Dashboard';

export function Interventions() {
  const db = useDb();
  const ivs = [...db.interventions].reverse();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Extra help</h1>
          <p className="muted">Every child who got extra help, what was done, and whether it worked when they were checked again.</p>
        </div>
      </div>
      <div className="stack">
        {ivs.map((iv) => {
          const o = interventionOutcome(iv);
          const teacher = db.assignments.find((a) => a.classId === iv.classId && a.area === iv.area)!.teacherId;
          return (
            <div className="card" key={iv.id}>
              <div className="card-head">
                <div>
                  <h2>
                    {subName(iv.subStrandId)} · {classLabel(db, iv.classId)} {AREA_NAMES[iv.area]}
                  </h2>
                  <p className="muted small">
                    {ACTION_NAMES[iv.action]} · logged {fmtDate(iv.createdAt)} (week {iv.week}) · {teacherName(db, teacher)}
                    {iv.note ? ` · “${iv.note}”` : ''}
                  </p>
                </div>
                {o ? (
                  <span className="pill good">
                    ✓ {o.improved}/{o.n} improved · {o.meeting} at ME+
                  </span>
                ) : (
                  <a className="btn" href={`#/teacher/${teacher}/followup/${iv.id}`}>
                    Record follow-up check
                  </a>
                )}
              </div>
              <div className="scroll-x">
                <table className="heat" style={{ width: 'auto' }}>
                  <thead>
                    <tr>
                      <th>Learner</th>
                      <th className="c">Before</th>
                      <th className="c">After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {iv.learnerIds.map((id) => (
                      <tr key={id}>
                        <td className="small" style={{ paddingRight: 16 }}>
                          {learnerName(db, id)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <LevelBadge level={iv.baseline[id]} w={40} />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {iv.followUp ? <LevelBadge level={iv.followUp[id]} w={40} /> : <span className="muted small">pending</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
