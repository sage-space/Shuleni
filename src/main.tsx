import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';
import { TooltipProvider, useRoute } from './components/ui';
import { Dashboard } from './views/Dashboard';
import { ClassView } from './views/ClassView';
import { Interventions } from './views/Interventions';
import { FollowUp, LogLesson, RunCheck, TeacherHome, TeacherPicker } from './views/Teacher';
import { About } from './views/About';
import { Transport } from './views/Transport';
import { useDb } from './data/store';
import { currentWeek } from './lib/metrics';
import type { LearningAreaKey } from './data/types';

const I = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  class: <path d="M4 5h16v11H4zM8 20h8M12 16v4" />,
  help: <path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z" />,
  teach: <path d="M3 8l9-4 9 4-9 4zM7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5" />,
  bus: <path d="M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1zM4 11h16M7 17v2M17 17v2M7.5 14h.01M16.5 14h.01" />,
  info: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" />,
};
const Icon = ({ d }: { d: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

const Mark = () => (
  <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
    <rect width="30" height="30" rx="9" fill="#ffd27a" />
    {[0, 72, 144, 216, 288].map((r) => (
      <ellipse key={r} cx="15" cy="15" rx="3.4" ry="6.4" transform={`rotate(${r} 15 15) translate(0 -5)`} fill="#4b2ea8" />
    ))}
    <circle cx="15" cy="15" r="2.6" fill="#ffd27a" />
  </svg>
);

function App() {
  const r = useRoute();
  const db = useDb();
  const section =
    r[0] === 'teacher' ? 'teacher' : r[0] === 'interventions' ? 'interventions' : r[0] === 'about' ? 'about' : r[0] === 'transport' ? 'transport' : r[0] === 'class' ? 'class' : 'owner';

  let page;
  if (r[0] === 'class') page = <ClassView classId={r[1]} area={r[2] as LearningAreaKey} />;
  else if (r[0] === 'interventions') page = <Interventions />;
  else if (r[0] === 'about') page = <About />;
  else if (r[0] === 'transport') page = <Transport />;
  else if (r[0] === 'teacher' && !r[1]) page = <TeacherPicker />;
  else if (r[0] === 'teacher' && r[2] === 'log') page = <LogLesson teacherId={r[1]} classId={r[3]} area={r[4] as LearningAreaKey} />;
  else if (r[0] === 'teacher' && r[2] === 'check') page = <RunCheck key={r[3]} teacherId={r[1]} lessonId={r[3]} />;
  else if (r[0] === 'teacher' && r[2] === 'followup') page = <FollowUp teacherId={r[1]} interventionId={r[3]} />;
  else if (r[0] === 'teacher') page = <TeacherHome teacherId={r[1]} />;
  else page = <Dashboard />;

  const link = (href: string, label: string, key: string | string[], icon: ReactNode) => (
    <a href={href} aria-current={(Array.isArray(key) ? key : [key]).includes(section) ? 'page' : undefined}>
      <Icon d={icon} />
      {label}
    </a>
  );

  return (
    <TooltipProvider>
      <div className="app">
        <aside className="side">
          <a className="logo" href="#/">
            <Mark />
            <span>
              <b>Shuleni</b>
              <small>by LeanNova</small>
            </span>
          </a>
          <div className="school-card">
            <b>{db.schools[0].name}</b>
            <span>
              {db.term.label.replace(' (sample)', '')} · Week {currentWeek(db)} of {db.term.weeks}
            </span>
          </div>
          <nav className="navgroup" aria-label="Owner">
            <span className="lbl">Your school</span>
            {link('#/', 'Morning briefing', ['owner', 'class'], I.home)}
            {link('#/interventions', 'Extra help', 'interventions', I.help)}
            {link('#/transport', 'Transport', 'transport', I.bus)}
          </nav>
          <nav className="navgroup" aria-label="Teachers">
            <span className="lbl">In the classroom</span>
            {link('#/teacher', 'Teacher app', 'teacher', I.teach)}
          </nav>
          <div className="side-foot">
            <span className="sample-chip">Sample data</span>
            <p style={{ marginTop: 8 }}>
              Fictional school, staff and learners. <a href="#/about">How it works</a>
            </p>
          </div>
        </aside>

        <div style={{ minWidth: 0 }}>
          <header className="mobile-top">
            <a className="logo" href="#/">
              <Mark />
              <span>
                <b>Shuleni</b>
                <small>
                  {db.schools[0].name} · Week {currentWeek(db)}
                </small>
              </span>
            </a>
            <a className="sample-chip" href="#/about" style={{ textDecoration: 'none' }}>
              Sample data
            </a>
          </header>
          <main>{page}</main>
        </div>

        <nav className="tabbar" aria-label="Sections">
          {link('#/', 'Briefing', ['owner', 'class', 'interventions'], I.home)}
          {link('#/teacher', 'Teacher', 'teacher', I.teach)}
          {link('#/transport', 'Transport', 'transport', I.bus)}
          {link('#/about', 'About', 'about', I.info)}
        </nav>
      </div>
    </TooltipProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
