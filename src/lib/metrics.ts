// Derived analytics. Pure functions over the Db: the same code would run
// server-side or over imported vendor data.

import { CURRICULUM, curriculumKey, subStrand } from '../data/cbc';
import type { Assignment, Check, Db, LearningAreaKey, Learner, Lesson, RubricLevel, SubStrand } from '../data/types';

/** Share of learners at ME or EE that counts as "on track" for a class check. */
export const TARGET_SHARE = 0.65;
/** Below this, a teacher's recent results suggest offering support. */
export const SUPPORT_SHARE = 0.55;

export function weekOf(termStart: string, date: string) {
  const [y1, m1, d1] = termStart.split('-').map(Number);
  const [y2, m2, d2] = date.split('-').map(Number);
  const days = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  return Math.floor(days / 7) + 1;
}

export function currentWeek(db: Db) {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return Math.max(1, Math.min(db.term.weeks, weekOf(db.term.startDate, today)));
}

export const share = (levels: RubricLevel[]) =>
  levels.length ? levels.filter((l) => l >= 3).length / levels.length : NaN;

export const pct = (x: number) => (Number.isNaN(x) ? '–' : `${Math.round(x * 100)}%`);

export function checkFor(db: Db, lessonId: string): Check | undefined {
  return db.checks.find((c) => c.lessonId === lessonId);
}

export function scheme(grade: number, area: LearningAreaKey): SubStrand[] {
  return CURRICULUM[curriculumKey(grade, area)].subStrands;
}

export const gradeOf = (db: Db, classId: string) => db.classes.find((c) => c.id === classId)!.grade;
export const teacherName = (db: Db, id: string) => db.teachers.find((t) => t.id === id)?.name ?? '';
export const learnerName = (db: Db, id: string) => db.learners.find((l) => l.id === id)?.name ?? '';
export const classLabel = (db: Db, classId: string) => {
  const c = db.classes.find((x) => x.id === classId)!;
  return `Grade ${c.grade} ${c.stream}`;
};

function lessonsFor(db: Db, classId: string, area: LearningAreaKey): Lesson[] {
  return db.lessons
    .filter((l) => l.classId === classId && l.area === area)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Coverage ----------

export type CoverageStatus = 'taught' | 'behind' | 'thisWeek' | 'upcoming';

export interface CoverageCell {
  sub: SubStrand;
  status: CoverageStatus;
  lessons: number;
  /** ME+ share on the latest check for this sub-strand. */
  latestShare: number;
  checked: boolean;
}

export function coverage(db: Db, classId: string, area: LearningAreaKey): CoverageCell[] {
  const wk = currentWeek(db);
  const ls = lessonsFor(db, classId, area);
  return scheme(gradeOf(db, classId), area).map((sub) => {
    const mine = ls.filter((l) => l.subStrandId === sub.id);
    const checks = mine.map((l) => checkFor(db, l.id)).filter(Boolean) as Check[];
    const latest = checks[checks.length - 1];
    let status: CoverageStatus;
    if (mine.length) status = 'taught';
    else if (sub.plannedWeek < wk) status = 'behind';
    else if (sub.plannedWeek === wk) status = 'thisWeek';
    else status = 'upcoming';
    return {
      sub,
      status,
      lessons: mine.length,
      latestShare: latest ? share(Object.values(latest.levels)) : NaN,
      checked: !!latest,
    };
  });
}

// ---------- Teacher / class summary ----------

export interface TeachingSummary {
  assignment: Assignment;
  grade: number;
  lessons: number;
  checkRate: number;
  coverageDue: number;
  coverageDone: number;
  /** ME+ share per week (index 0 = week 1). NaN when no check that week. */
  weekly: number[];
  recentShare: number;
  reasons: string[];
}

export function teachingSummaries(db: Db): TeachingSummary[] {
  const wk = currentWeek(db);
  return db.assignments.map((a) => {
    const grade = gradeOf(db, a.classId);
    const ls = lessonsFor(db, a.classId, a.area);
    const withCheck = ls.filter((l) => checkFor(db, l.id));
    const cov = coverage(db, a.classId, a.area);
    const due = cov.filter((c) => c.sub.plannedWeek < wk);
    const done = due.filter((c) => c.status === 'taught');
    const weekly = Array.from({ length: db.term.weeks }, (_, i) => {
      const lv = withCheck.filter((l) => l.week === i + 1).flatMap((l) => Object.values(checkFor(db, l.id)!.levels));
      return share(lv);
    });
    const recentLv = withCheck.filter((l) => l.week > wk - 3).flatMap((l) => Object.values(checkFor(db, l.id)!.levels));
    const recentShare = share(recentLv);
    const checkRate = ls.length ? withCheck.length / ls.length : NaN;
    const reasons: string[] = [];
    if (recentShare < SUPPORT_SHARE) reasons.push(`Post-lesson results at ${pct(recentShare)} ME+ over the last 3 weeks`);
    if (due.length && done.length / due.length < 0.8) reasons.push(`${due.length - done.length} sub-strands behind the scheme of work`);
    if (checkRate < 0.7) reasons.push(`Checks run after ${pct(checkRate)} of lessons, so the picture is incomplete`);
    return {
      assignment: a,
      grade,
      lessons: ls.length,
      checkRate,
      coverageDue: due.length,
      coverageDone: done.length,
      weekly,
      recentShare,
      reasons,
    };
  });
}

// ---------- Learners to intervene ----------

export interface LearnerFlag {
  learner: Learner;
  classId: string;
  area: LearningAreaKey;
  recent: { subStrandId: string; level: RubricLevel; date: string }[];
  /** Sub-strand with the lowest recent level (most recent wins ties). */
  focusSubId: string;
  inIntervention: boolean;
}

export function learnerFlags(db: Db): LearnerFlag[] {
  const out: LearnerFlag[] = [];
  for (const a of db.assignments) {
    const checked = lessonsFor(db, a.classId, a.area).filter((l) => checkFor(db, l.id));
    const last = checked.slice(-3);
    const open = db.interventions.filter((iv) => iv.classId === a.classId && iv.area === a.area && !iv.followUp);
    for (const learner of db.learners.filter((l) => l.classId === a.classId)) {
      const recent = last
        .map((l) => ({ subStrandId: l.subStrandId, date: l.date, level: checkFor(db, l.id)!.levels[learner.id] }))
        .filter((r) => r.level !== undefined);
      if (recent.length < 2) continue;
      const low = recent.filter((r) => r.level <= 2).length;
      const avg = recent.reduce((s, r) => s + r.level, 0) / recent.length;
      if (low < 2 || avg > 2 || !recent.some((r) => r.level === 1)) continue;
      const focus = [...recent].reverse().reduce((m, r) => (r.level < m.level ? r : m));
      out.push({
        learner,
        classId: a.classId,
        area: a.area,
        recent,
        focusSubId: focus.subStrandId,
        inIntervention: open.some((iv) => iv.learnerIds.includes(learner.id)),
      });
    }
  }
  return out;
}

// ---------- Trend ----------

export function weeklyTrend(db: Db, area: LearningAreaKey): number[] {
  return Array.from({ length: db.term.weeks }, (_, i) => {
    const lv = db.lessons
      .filter((l) => l.area === area && l.week === i + 1)
      .flatMap((l) => Object.values(checkFor(db, l.id)?.levels ?? {}));
    return share(lv);
  });
}

// ---------- Learner × sub-strand matrix ----------

/** Latest level per learner per sub-strand for one class and area. */
export function learnerMatrix(db: Db, classId: string, area: LearningAreaKey) {
  const m: Record<string, Record<string, RubricLevel>> = {};
  for (const l of lessonsFor(db, classId, area)) {
    const c = checkFor(db, l.id);
    if (!c) continue;
    for (const [lid, lvl] of Object.entries(c.levels)) (m[lid] ??= {})[l.subStrandId] = lvl;
  }
  return m;
}

export function latestLevels(db: Db, classId: string, subStrandId: string): Record<string, RubricLevel> {
  const ls = db.lessons.filter((l) => l.classId === classId && l.subStrandId === subStrandId);
  const cs = ls.map((l) => checkFor(db, l.id)).filter(Boolean) as Check[];
  return cs.length ? cs[cs.length - 1].levels : {};
}

/** Next sub-strand in the scheme the class hasn't been taught yet. */
export function nextSubStrand(db: Db, classId: string, area: LearningAreaKey): SubStrand | undefined {
  return coverage(db, classId, area).find((c) => c.status !== 'taught')?.sub;
}

export const subName = (id: string) => subStrand(id)?.name ?? id;
