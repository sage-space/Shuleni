import type { TransportData } from './transport';

// Vendor-neutral data model. School → class → teacher → learner, so a
// multi-school roll-up needs no schema change. Results from any source
// (this app, a vendor API, a spreadsheet import) normalise to RubricLevel.

/** CBC 4-level rubric: 4 = EE, 3 = ME, 2 = AE, 1 = BE. */
export type RubricLevel = 1 | 2 | 3 | 4;

export type LearningAreaKey = 'math' | 'eng';

export interface SubStrand {
  id: string; // e.g. "g4-math-3.2"
  code: string; // e.g. "3.2"
  name: string;
  strandCode: string;
  /** Week of term this sub-strand is planned in the (sample) scheme of work. */
  plannedWeek: number;
}

export interface Strand {
  code: string;
  name: string;
}

export interface CurriculumArea {
  grade: number;
  area: LearningAreaKey;
  strands: Strand[];
  subStrands: SubStrand[];
}

export interface School {
  id: string;
  name: string;
  county: string;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  grade: number;
  stream: string;
}

export interface Teacher {
  id: string;
  schoolId: string;
  name: string;
}

/** Who teaches which learning area to which class. */
export interface Assignment {
  classId: string;
  area: LearningAreaKey;
  teacherId: string;
}

export interface Learner {
  id: string;
  classId: string;
  name: string;
}

export interface Lesson {
  id: string;
  classId: string;
  area: LearningAreaKey;
  teacherId: string;
  subStrandId: string;
  date: string; // ISO date
  week: number;
  note?: string;
}

export type CheckMode = 'rubric' | 'score';

export type CheckSource = 'shuleni' | 'import';

/** A post-lesson check. One per lesson at most. */
export interface Check {
  id: string;
  lessonId: string;
  mode: CheckMode;
  /** Number of items when mode = 'score'. */
  items?: number;
  source: CheckSource;
  createdAt: string;
  /** learnerId → level. Absent learners are simply missing. */
  levels: Record<string, RubricLevel>;
  /** learnerId → raw score (mode = 'score' only). */
  scores?: Record<string, number>;
}

export type ActionType = 'reteach' | 'peer' | 'specialist' | 'parent';

export interface Intervention {
  id: string;
  classId: string;
  area: LearningAreaKey;
  subStrandId: string;
  learnerIds: string[];
  action: ActionType;
  note?: string;
  createdAt: string;
  week: number;
  /** Levels before the action (from the latest check on that sub-strand). */
  baseline: Record<string, RubricLevel>;
  /** Levels from the follow-up check, once run. */
  followUp?: Record<string, RubricLevel>;
  followUpAt?: string;
}

export interface Term {
  label: string;
  startDate: string; // Monday of week 1
  weeks: number;
}

export interface Db {
  version: number;
  seededAt: string;
  /** False while the data is untouched sample data (safe to re-seed). */
  userEdited: boolean;
  term: Term;
  schools: School[];
  classes: SchoolClass[];
  teachers: Teacher[];
  assignments: Assignment[];
  learners: Learner[];
  lessons: Lesson[];
  checks: Check[];
  interventions: Intervention[];
  transport: TransportData;
}
