// Tiny store over the Db. The prototype persists to the browser; swapping this
// module for API calls is the only change needed to move to a backend.

import { useSyncExternalStore } from 'react';
import { DB_VERSION, isoDate, seedDb } from './seed';
import type { Route, Stop, TransportData, TransportSettings, Vehicle } from './transport';
import type { ActionType, Check, Db, Intervention, LearningAreaKey, Lesson, RubricLevel } from './types';
import { weekOf } from '../lib/metrics';

const KEY = 'shuleni.db';

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as Db;
      // Untouched sample data is refreshed each calendar week so the demo
      // always reads "week 8, as of today".
      const sameWeek = weekOf(db.term.startDate, isoDate(new Date())) === 8;
      if (db.version === DB_VERSION && (db.userEdited || sameWeek)) return db;
    }
  } catch {
    /* storage unavailable or corrupt: fall through to fresh sample data */
  }
  return seedDb();
}

let db: Db = load();
const listeners = new Set<() => void>();

function commit(next: Db) {
  db = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* private mode etc.: keep working in memory */
  }
  listeners.forEach((l) => l());
}

export function useDb(): Db {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => db,
  );
}

let n = Date.now();
const uid = (p: string) => `${p}-${(n++).toString(36)}`;

export const actions = {
  reset() {
    commit(seedDb());
  },

  logLesson(input: { classId: string; area: LearningAreaKey; teacherId: string; subStrandId: string; date: string; note?: string }): Lesson {
    const lesson: Lesson = { id: uid('les'), week: weekOf(db.term.startDate, input.date), ...input };
    commit({ ...db, userEdited: true, lessons: [...db.lessons, lesson] });
    return lesson;
  },

  saveCheck(input: Omit<Check, 'id' | 'createdAt' | 'source'>) {
    const check: Check = { id: uid('chk'), createdAt: isoDate(new Date()), source: 'shuleni', ...input };
    commit({ ...db, userEdited: true, checks: [...db.checks.filter((c) => c.lessonId !== input.lessonId), check] });
    return check;
  },

  logIntervention(input: {
    classId: string;
    area: LearningAreaKey;
    subStrandId: string;
    learnerIds: string[];
    action: ActionType;
    note?: string;
    baseline: Record<string, RubricLevel>;
  }): Intervention {
    const today = isoDate(new Date());
    const iv: Intervention = { id: uid('int'), createdAt: today, week: weekOf(db.term.startDate, today), ...input };
    commit({ ...db, userEdited: true, interventions: [...db.interventions, iv] });
    return iv;
  },

  // ---------- Transport ----------
  setTransport(fn: (t: TransportData) => TransportData) {
    commit({ ...db, userEdited: true, transport: fn(db.transport) });
  },
  updateStop(id: string, patch: Partial<Stop>) {
    actions.setTransport((t) => ({ ...t, stops: t.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  },
  addStop(stop: Omit<Stop, 'id' | 'active'>) {
    actions.setTransport((t) => ({ ...t, stops: [...t.stops, { ...stop, id: uid('stp'), active: true }] }));
  },
  updateVehicle(id: string, patch: Partial<Vehicle>) {
    actions.setTransport((t) => ({ ...t, vehicles: t.vehicles.map((v) => (v.id === id ? { ...v, ...patch } : v)) }));
  },
  updateSettings(patch: Partial<TransportSettings>) {
    actions.setTransport((t) => ({ ...t, settings: { ...t.settings, ...patch } }));
  },
  adoptRoutes(routes: Route[]) {
    actions.setTransport((t) => ({ ...t, currentRoutes: routes, adoptedAt: isoDate(new Date()) }));
  },

  recordFollowUp(id: string, followUp: Record<string, RubricLevel>) {
    commit({
      ...db,
      userEdited: true,
      interventions: db.interventions.map((iv) =>
        iv.id === id ? { ...iv, followUp, followUpAt: isoDate(new Date()) } : iv,
      ),
    });
  },
};
