'use client';

import {useEffect, useState} from 'react';
import {Timer} from 'lucide-react';
import type {Project} from '@/lib/projects';
import {elapsedTime, formatElapsed} from '@/lib/project-timer';

export default function ActiveTimers({projects, onOpen}: {
  projects: Project[];
  onOpen: (id: string) => void;
}) {
  const active = projects.flatMap(({id, name, client, timer}) =>
    timer && timer.startedAt !== null ? [{id, name, client, timer, start: timer.startedAt}] : []
  ).sort((a, b) => a.start - b.start);
  const [now, setNow] = useState(Date.now);
  const ticking = active.length > 0;
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ticking]);
  if (!ticking) return null;

  return <section className="active-timers" aria-label="Active timers">
    <h3>Active timers</h3>
    <div className="active-timer-list">{active.map(({id, name, client, timer}) =>
      <button type="button" key={id} onClick={() => onOpen(id)} title={client + ' — ' + name}
        aria-label={'Open timer for ' + client + ' — ' + name}>
        <Timer size={15} aria-hidden="true"/>
        <span className="active-timer-name">{name}</span>
        <time>{formatElapsed(elapsedTime(timer, now))}</time>
      </button>
    )}</div>
  </section>;
}
