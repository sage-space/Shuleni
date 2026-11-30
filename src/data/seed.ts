// Deterministic SAMPLE data: one school, Grades 4–6, 6 teachers, 120 learners,
// Mathematics and English. All names are fictional. The term is placed so that
// the day of seeding falls in week 8 of a 10-week term.

import { CURRICULUM, curriculumKey } from './cbc';
import type {
  Assignment,
  Check,
  Db,
  Intervention,
  LearningAreaKey,
  Learner,
  Lesson,
  RubricLevel,
  SchoolClass,
  Teacher,
} from './types';
import { seedTransport } from './transport';

export const DB_VERSION = 3;
export const CURRENT_WEEK_AT_SEED = 8;
export const TERM_WEEKS = 10;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function scoreToLevel(score: number, items: number): RubricLevel {
  const p = score / items;
  if (p >= 0.9) return 4;
  if (p >= 0.7) return 3;
  if (p >= 0.4) return 2;
  return 1;
}

export const isoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
};

function mondayOf(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Mon = 0
  x.setDate(x.getDate() - dow);
  return x;
}

const FIRST = [
  'Achieng', 'Amani', 'Baraka', 'Chege', 'Wanjiru', 'Kipchoge', 'Njeri', 'Omondi', 'Zawadi', 'Kamau',
  'Imani', 'Juma', 'Nyambura', 'Kiprono', 'Atieno', 'Mutua', 'Neema', 'Otieno', 'Wambui', 'Kibet',
  'Makena', 'Ochieng', 'Halima', 'Mwangi', 'Akinyi', 'Barasa', 'Chebet', 'Wafula', 'Nekesa', 'Musa',
  'Faith', 'Brian', 'Mercy', 'Kevin', 'Joy', 'Ian', 'Esther', 'Victor', 'Sharon', 'Dennis',
  'Aisha', 'Tumaini', 'Shiro', 'Kendi', 'Liam', 'Nia', 'Jabali', 'Waceke', 'Sifa', 'Rehema',
];
const LAST = [
  'Mwangi', 'Otieno', 'Kariuki', 'Wanjala', 'Cheruiyot', 'Njoroge', 'Odhiambo', 'Mutiso', 'Kiplagat',
  'Wekesa', 'Ndungu', 'Onyango', 'Kimani', 'Rotich', 'Muriuki', 'Achola', 'Gitau', 'Langat', 'Owino',
  'Nyaga', 'Barasa', 'Korir', 'Maina', 'Okoth', 'Wairimu', 'Kiprotich', 'Nduta', 'Simiyu', 'Mbugua',
];

interface TeacherProfile {
  name: string;
  grade: number;
  area: LearningAreaKey;
  effect: number; // added to learner ability
  pace: number; // sub-strands per week (1 = on scheme)
  checkRate: number; // share of lessons followed by a check
}

const PROFILES: TeacherProfile[] = [
  { name: 'Mercy Wanjiku', grade: 4, area: 'math', effect: 0.25, pace: 1, checkRate: 0.95 },
  { name: 'Peter Kamau', grade: 4, area: 'eng', effect: 0.05, pace: 1, checkRate: 0.9 },
  { name: 'Brian Otieno', grade: 5, area: 'math', effect: -0.5, pace: 1, checkRate: 0.9 },
  { name: 'Grace Akinyi', grade: 5, area: 'eng', effect: 0.35, pace: 1, checkRate: 0.95 },
  { name: 'Daniel Mwangi', grade: 6, area: 'math', effect: 0.0, pace: 1, checkRate: 0.55 },
  { name: 'Faith Chebet', grade: 6, area: 'eng', effect: 0.15, pace: 0.66, checkRate: 0.9 },
];

const HARD: Record<string, number> = {
  Fractions: 0.55, Decimals: 0.4, Percentages: 0.6, Volume: 0.45, 'Squares and square roots': 0.4,
  'Creative writing': 0.35, 'Intensive reading': 0.3, Tenses: 0.3, 'Verbs and tenses': 0.3,
};

export function seedDb(now = new Date()): Db {
  const rand = mulberry32(20261211);
  const gauss = () => {
    const u = Math.max(rand(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

  const start = mondayOf(now);
  start.setDate(start.getDate() - 7 * (CURRENT_WEEK_AT_SEED - 1));
  const termStart = isoDate(start);
  const today = isoDate(now);

  const schoolId = 'sch-1';
  const classes: SchoolClass[] = [4, 5, 6].map((g) => ({
    id: `cls-g${g}`,
    schoolId,
    grade: g,
    stream: 'East',
  }));

  const teachers: Teacher[] = PROFILES.map((p, i) => ({ id: `tch-${i + 1}`, schoolId, name: p.name }));
  const assignments: Assignment[] = PROFILES.map((p, i) => ({
    classId: `cls-g${p.grade}`,
    area: p.area,
    teacherId: `tch-${i + 1}`,
  }));

  // Learners: 40 per class, latent ability per area, ~5 who struggle.
  const learners: Learner[] = [];
  const ability: Record<string, Record<LearningAreaKey, number>> = {};
  const used = new Set<string>();
  for (const c of classes) {
    for (let i = 0; i < 40; i++) {
      let name = '';
      do name = `${pick(FIRST)} ${pick(LAST)}`;
      while (used.has(name));
      used.add(name);
      const id = `lrn-${c.grade}-${String(i + 1).padStart(2, '0')}`;
      learners.push({ id, classId: c.id, name });
      const struggling = i % 8 === 3;
      const base = struggling ? -1.25 + gauss() * 0.3 : 0.45 + gauss() * 0.7;
      ability[id] = { math: base + gauss() * 0.35, eng: base + gauss() * 0.35 };
    }
  }

  const lessons: Lesson[] = [];
  const checks: Check[] = [];
  let lessonN = 0;

  const levelFrom = (z: number): RubricLevel => (z > 1.05 ? 4 : z > -0.05 ? 3 : z > -0.95 ? 2 : 1);

  PROFILES.forEach((p, ti) => {
    const classId = `cls-g${p.grade}`;
    const teacherId = `tch-${ti + 1}`;
    const scheme = CURRICULUM[curriculumKey(p.grade, p.area)].subStrands;
    const classLearners = learners.filter((l) => l.classId === classId);
    const lessonCountBySub: Record<string, number> = {};

    for (let week = 1; week <= CURRENT_WEEK_AT_SEED; week++) {
      for (const [slot, dayOffset] of [[0, 1], [1, 3]] as const) {
        const date = addDays(termStart, (week - 1) * 7 + dayOffset);
        if (date > today) continue;
        const idx = Math.min(scheme.length - 1, Math.floor((week - 1 + slot / 2) * p.pace));
        const sub = scheme[idx];
        const nth = (lessonCountBySub[sub.id] = (lessonCountBySub[sub.id] ?? 0) + 1);
        const lesson: Lesson = {
          id: `les-${++lessonN}`,
          classId,
          area: p.area,
          teacherId,
          subStrandId: sub.id,
          date,
          week,
        };
        lessons.push(lesson);
        if (rand() > p.checkRate) continue;

        const mode = p.area === 'math' ? 'score' : 'rubric';
        const items = 5;
        const levels: Record<string, RubricLevel> = {};
        const scores: Record<string, number> = {};
        const diff = HARD[sub.name] ?? 0;
        for (const l of classLearners) {
          if (rand() < 0.05) continue; // absent
          const z = ability[l.id][p.area] + p.effect - diff + 0.3 * (nth - 1) + 0.03 * week + gauss() * 0.55;
          const lvl = levelFrom(z);
          if (mode === 'score') {
            const s = lvl === 4 ? 5 : lvl === 3 ? 4 : lvl === 2 ? (rand() < 0.5 ? 2 : 3) : rand() < 0.5 ? 0 : 1;
            scores[l.id] = s;
            levels[l.id] = scoreToLevel(s, items);
          } else {
            levels[l.id] = lvl;
          }
        }
        checks.push({
          id: `chk-${lessonN}`,
          lessonId: lesson.id,
          mode,
          items: mode === 'score' ? items : undefined,
          source: 'shuleni',
          createdAt: date,
          levels,
          scores: mode === 'score' ? scores : undefined,
        });
      }
    }
  });

  // Seeded interventions: two closed with a follow-up, one awaiting follow-up.
  const interventions: Intervention[] = [];
  const latestCheckFor = (classId: string, subId: string) => {
    const ls = lessons.filter((l) => l.classId === classId && l.subStrandId === subId);
    const cs = checks.filter((c) => ls.some((l) => l.id === c.lessonId));
    return cs[cs.length - 1];
  };
  const mk = (
    classId: string,
    area: LearningAreaKey,
    subName: string,
    action: Intervention['action'],
    week: number,
    note: string,
    lift: number | null,
  ) => {
    const grade = Number(classId.slice(-1));
    const sub = CURRICULUM[curriculumKey(grade, area)].subStrands.find((s) => s.name === subName)!;
    const chk = latestCheckFor(classId, sub.id);
    if (!chk) return;
    const below = Object.entries(chk.levels)
      .filter(([, v]) => v <= 2)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 7);
    const baseline = Object.fromEntries(below) as Record<string, RubricLevel>;
    const iv: Intervention = {
      id: `int-${interventions.length + 1}`,
      classId,
      area,
      subStrandId: sub.id,
      learnerIds: below.map(([id]) => id),
      action,
      note,
      createdAt: addDays(termStart, (week - 1) * 7 + 4),
      week,
      baseline,
    };
    if (lift !== null) {
      iv.followUp = Object.fromEntries(
        below.map(([id, v]) => [id, Math.min(4, Math.max(1, v + (rand() < lift ? 1 : 0) + (rand() < 0.15 ? 1 : 0))) as RubricLevel]),
      );
      iv.followUpAt = addDays(termStart, week * 7 + 2);
    }
    interventions.push(iv);
  };
  mk('cls-g4', 'math', 'Fractions', 'reteach', 1, 'Small-group re-teach with fraction strips.', 0.8);
  mk('cls-g5', 'math', 'Percentages', 'peer', 3, 'Paired with ME/EE learners for practice.', 0.45);
  mk('cls-g5', 'math', 'Volume', 'specialist', 5, 'Specialist teacher shared a hands-on cube activity.', null);

  return {
    version: DB_VERSION,
    seededAt: now.toISOString(),
    userEdited: false,
    term: { label: 'Term 3 (sample)', startDate: termStart, weeks: TERM_WEEKS },
    schools: [{ id: schoolId, name: 'Sample Academy', county: 'Nairobi' }],
    classes,
    teachers,
    assignments,
    learners,
    lessons,
    checks,
    interventions,
    transport: seedTransport(),
  };
}
