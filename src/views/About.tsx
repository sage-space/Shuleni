import { useState } from 'react';
import { actions } from '../data/store';

export function About() {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <div className="phone" style={{ maxWidth: 720 }}>
      <h1 style={{ marginBottom: 12 }}>About this prototype</h1>
      <div className="card stack" style={{ gap: 10 }}>
        <p style={{ margin: 0 }}>
          <b>All data here is sample data.</b> The school, teachers and learners are fictional and generated for the demo. Nothing is sent to a
          server: entries are saved only in this browser.
        </p>
        <p style={{ margin: 0 }}>
          <b>The loop it demonstrates:</b> a teacher logs a lesson against a CBE sub-strand → runs a 3–5 item post-lesson check (or taps rubric
          levels) → the owner sees coverage and results by class and teacher → learners with repeated gaps are flagged → an action is logged → a
          follow-up check shows whether it worked.
        </p>
        <p style={{ margin: 0 }}>
          <b>Curriculum:</b> strands and sub-strands follow the shape of the KICD Upper Primary designs, with a sample 10-week scheme of work. They
          are a draft to verify against the designs and schemes the pilot school uses. Levels use the 4-point CBE rubric: EE, ME, AE, BE.
        </p>
        <p style={{ margin: 0 }}>
          <b>Rules used:</b> "on track" means at least 65% of learners at ME or above. Support is suggested when a class has been below 55% for
          3 weeks, is 20% or more behind the scheme, or runs checks after fewer than 70% of lessons. A learner is flagged at AE or BE on 2 of
          their class's last 3 checks, with at least one BE. These thresholds are settings to agree with the school.
        </p>
        <p style={{ margin: 0 }}>
          <b>Transport:</b> pickup points are neighbourhood centres in Nairobi, not real addresses. Distances are straight-line × 1.4 for road
          detours, so they are good for comparing plans, not for navigation. Fuel use, diesel price and vehicle day costs are sample values
          you can edit on the Transport page.
        </p>
        <p style={{ margin: 0 }}>
          <b>Vendor-neutral:</b> results from any assessment tool can feed the same model, as long as they are tagged to a sub-strand and
          converted to a rubric level.
        </p>
        <div className="row">
          {!confirming ? (
            <button className="btn" onClick={() => { setConfirming(true); setDone(false); }}>
              Reset sample data
            </button>
          ) : (
            <>
              <span className="small">This discards your entries.</span>
              <button className="btn primary" onClick={() => { actions.reset(); setConfirming(false); setDone(true); }}>
                Yes, reset
              </button>
              <button className="btn" onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </>
          )}
          {done && <span className="small" style={{ color: 'var(--good-ink)' }}>✓ Fresh sample data loaded.</span>}
        </div>
      </div>
    </div>
  );
}
