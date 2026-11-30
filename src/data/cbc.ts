// CBC taxonomy as data: learning area → strand → sub-strand, plus the 4-level
// rubric. DRAFT: strand and sub-strand names follow the shape of the KICD
// Upper Primary curriculum designs but must be verified against the designs
// (and the term's scheme of work) the pilot school actually uses.

import type { CurriculumArea, LearningAreaKey, RubricLevel, Strand, SubStrand } from './types';

export const AREA_NAMES: Record<LearningAreaKey, string> = {
  math: 'Mathematics',
  eng: 'English',
};

export const LEVELS: { level: RubricLevel; code: string; name: string }[] = [
  { level: 4, code: 'EE', name: 'Exceeding expectations' },
  { level: 3, code: 'ME', name: 'Meeting expectations' },
  { level: 2, code: 'AE', name: 'Approaching expectations' },
  { level: 1, code: 'BE', name: 'Below expectations' },
];

export const levelCode = (l: RubricLevel) => LEVELS.find((x) => x.level === l)!.code;
export const levelName = (l: RubricLevel) => LEVELS.find((x) => x.level === l)!.name;

type Row = [strandCode: string, code: string, name: string, plannedWeek: number];

const MATH_STRANDS: Strand[] = [
  { code: '1', name: 'Numbers' },
  { code: '2', name: 'Measurement' },
  { code: '3', name: 'Geometry' },
  { code: '4', name: 'Data Handling' },
];

const ENG_STRANDS: Strand[] = [
  { code: '1', name: 'Listening and Speaking' },
  { code: '2', name: 'Reading' },
  { code: '3', name: 'Grammar in Use' },
  { code: '4', name: 'Writing' },
];

// Sample Term 3 schemes of work: one sub-strand per week over a 10-week term.
const SCHEMES: Record<string, Row[]> = {
  'g4-math': [
    ['1', '1.4', 'Fractions', 1],
    ['1', '1.5', 'Decimals', 2],
    ['2', '2.1', 'Length', 3],
    ['2', '2.2', 'Area', 4],
    ['2', '2.3', 'Capacity', 5],
    ['2', '2.4', 'Mass', 6],
    ['2', '2.5', 'Time', 7],
    ['2', '2.6', 'Money', 8],
    ['3', '3.1', 'Angles', 9],
    ['4', '4.1', 'Bar graphs', 10],
  ],
  'g5-math': [
    ['1', '1.5', 'Fractions', 1],
    ['1', '1.6', 'Decimals', 2],
    ['1', '1.7', 'Percentages', 3],
    ['2', '2.2', 'Area', 4],
    ['2', '2.3', 'Volume', 5],
    ['2', '2.4', 'Capacity', 6],
    ['2', '2.6', 'Time', 7],
    ['2', '2.7', 'Money', 8],
    ['3', '3.1', 'Lines and angles', 9],
    ['4', '4.1', 'Bar graphs', 10],
  ],
  'g6-math': [
    ['1', '1.4', 'Fractions', 1],
    ['1', '1.5', 'Decimals', 2],
    ['1', '1.6', 'Squares and square roots', 3],
    ['2', '2.2', 'Area', 4],
    ['2', '2.3', 'Volume', 5],
    ['2', '2.5', 'Mass', 6],
    ['2', '2.6', 'Time', 7],
    ['2', '2.7', 'Money', 8],
    ['3', '3.2', '3-D objects', 9],
    ['4', '4.1', 'Data representation', 10],
  ],
  'g4-eng': [
    ['1', '1.1', 'Pronunciation and vocabulary', 1],
    ['2', '2.1', 'Reading fluency', 2],
    ['3', '3.1', 'Nouns and pronouns', 3],
    ['4', '4.1', 'Spelling and punctuation', 4],
    ['1', '1.2', 'Listening comprehension', 5],
    ['2', '2.2', 'Intensive reading', 6],
    ['3', '3.2', 'Verbs and tenses', 7],
    ['4', '4.2', 'Functional writing', 8],
    ['3', '3.3', 'Adjectives and adverbs', 9],
    ['4', '4.3', 'Creative writing', 10],
  ],
  'g5-eng': [
    ['1', '1.1', 'Pronunciation and vocabulary', 1],
    ['2', '2.1', 'Reading fluency', 2],
    ['3', '3.1', 'Pronouns', 3],
    ['4', '4.1', 'Punctuation', 4],
    ['1', '1.3', 'Conversational skills', 5],
    ['2', '2.2', 'Intensive reading', 6],
    ['3', '3.2', 'Tenses', 7],
    ['4', '4.2', 'Functional writing', 8],
    ['2', '2.3', 'Extensive reading', 9],
    ['4', '4.3', 'Creative writing', 10],
  ],
  'g6-eng': [
    ['1', '1.1', 'Pronunciation and vocabulary', 1],
    ['2', '2.1', 'Reading fluency', 2],
    ['3', '3.1', 'Conjunctions', 3],
    ['4', '4.1', 'Spelling and punctuation', 4],
    ['1', '1.2', 'Listening comprehension', 5],
    ['2', '2.2', 'Intensive reading', 6],
    ['3', '3.2', 'Tenses', 7],
    ['4', '4.2', 'Functional writing', 8],
    ['3', '3.3', 'Prepositions', 9],
    ['4', '4.3', 'Creative writing', 10],
  ],
};

export const curriculumKey = (grade: number, area: LearningAreaKey) => `g${grade}-${area}`;

export const CURRICULUM: Record<string, CurriculumArea> = Object.fromEntries(
  Object.entries(SCHEMES).map(([key, rows]) => {
    const [g, area] = key.split('-') as [string, LearningAreaKey];
    const subStrands: SubStrand[] = rows.map(([strandCode, code, name, plannedWeek]) => ({
      id: `${key}-${code}`,
      code,
      name,
      strandCode,
      plannedWeek,
    }));
    return [
      key,
      {
        grade: Number(g.slice(1)),
        area,
        strands: area === 'math' ? MATH_STRANDS : ENG_STRANDS,
        subStrands,
      },
    ];
  }),
);

const SUB_INDEX: Record<string, SubStrand> = Object.fromEntries(
  Object.values(CURRICULUM).flatMap((c) => c.subStrands.map((s) => [s.id, s])),
);

export const subStrand = (id: string) => SUB_INDEX[id];

export const strandName = (area: LearningAreaKey, strandCode: string) =>
  (area === 'math' ? MATH_STRANDS : ENG_STRANDS).find((s) => s.code === strandCode)?.name ?? '';
