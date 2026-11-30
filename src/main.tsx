import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { TooltipProvider, useRoute } from './components/ui';
import { Dashboard } from './views/Dashboard';
import { ClassView } from './views/ClassView';
import { Interventions } from './views/Interventions';
import { FollowUp, LogLesson, RunCheck, TeacherHome, TeacherPicker } from './views/Teacher';
import { About } from './views/About';
import { Transport } from './views/Transport';
import type { LearningAreaKey } from './data/types';

function App() {
  const r = useRoute();
  const section = r[0] === 'teacher' ? 'teacher' : r[0] === 'interventions' ? 'interventions' : r[0] === 'about' ? 'about' : r[0] === 'transport' ? 'transport' : 'owner';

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

  const link = (href: string, label: string, key: string) => (
    <a href={href} aria-current={section === key ? 'page' : undefined}>
      {label}
    </a>
  );

  return (
    <TooltipProvider>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#/">
            Shuleni<small>by LeanNova</small>
          </a>
          <nav className="nav">
            {link('#/', 'Owner view', 'owner')}
            {link('#/teacher', 'Teacher app', 'teacher')}
            {link('#/interventions', 'Interventions', 'interventions')}
            {link('#/transport', 'Transport', 'transport')}
            {link('#/about', 'About', 'about')}
          </nav>
        </div>
      </header>
      <div className="sample-banner">
        <div>
          <span>
            <b>Sample data.</b> Fictional school, teachers and learners for demonstration.
          </span>
          <a href="#/about" style={{ color: 'inherit' }}>
            How it works
          </a>
        </div>
      </div>
      <main>{page}</main>
    </TooltipProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
