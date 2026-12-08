'use client';

import {useEffect, useRef, useState} from 'react';
import {Timer, X} from 'lucide-react';
import {elapsedTime, formatElapsed, type TimerState} from '@/lib/project-timer';
import './project-timer.css';

const initial: TimerState = {elapsedMs: 0, startedAt: null};

export default function ProjectTimer({name, timer = initial, disabled, requested, onOpened, onSave}: {
  name: string;
  timer?: TimerState;
  disabled: boolean;
  requested: boolean;
  onOpened: () => void;
  onSave: (timer: TimerState) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const hand = useRef<SVGPathElement>(null);
  const sweep = useRef<SVGCircleElement>(null);
  const pending = useRef(false);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const running = timer.startedAt !== null;

  useEffect(() => {
    if (!requested) return;
    setNow(Date.now());
    setOpen(true);
    if (!dialog.current?.open) dialog.current?.showModal();
    onOpened();
  }, [requested, onOpened]);

  useEffect(() => {
    if (!open || !running) return;
    let frame = 0;
    let displayedSecond = -1;
    function paint() {
      const time = Date.now();
      const elapsed = elapsedTime({elapsedMs: timer.elapsedMs, startedAt: timer.startedAt}, time);
      const fraction = (elapsed % 60_000) / 60_000;
      hand.current?.setAttribute('transform', `rotate(${fraction * 360} 100 100)`);
      sweep.current?.setAttribute('stroke-dasharray', `${fraction} ${1 - fraction}`);
      const second = Math.floor(elapsed / 1000);
      if (second !== displayedSecond) {
        displayedSecond = second;
        setNow(time);
      }
      frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [open, running, timer.elapsedMs, timer.startedAt]);

  async function change(reset = false) {
    if (pending.current || disabled) return;
    const time = Date.now();
    const next = reset ? initial : running
      ? {elapsedMs: elapsedTime(timer, time), startedAt: null}
      : {...timer, startedAt: time};
    pending.current = true;
    setSaving(true);
    setError(false);
    try {
      setError(!await onSave(next));
    } finally {
      setNow(Date.now());
      setSaving(false);
      pending.current = false;
    }
  }

  const elapsed = elapsedTime(timer, now);
  const minuteFraction = (elapsed % 60_000) / 60_000;

  return <>
    <button type="button" className="project-edit-icon project-timer-trigger" title="Project timer" aria-label="Open project timer" onClick={() => {
      setNow(Date.now());
      setOpen(true);
      dialog.current?.showModal();
    }}><Timer size={21}/></button>
    <dialog ref={dialog} className="project-timer-dialog" aria-labelledby="project-timer-title"
      onClose={() => setOpen(false)} onClick={event => {
        if (event.target === dialog.current) {
          const rect = dialog.current.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current.close();
        }
      }}>
      <header><h2 id="project-timer-title">Project timer</h2><button type="button" className="secondary" aria-label="Close timer" onClick={() => dialog.current?.close()}><X size={18}/></button></header>
      <p>{name}</p>
      <div className="project-timer-face">
        <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
          <circle className="timer-track" cx="100" cy="100" r="86"/>
          <circle ref={sweep} className="timer-sweep" cx="100" cy="100" r="86" pathLength="1"
            strokeDasharray={`${minuteFraction} ${1 - minuteFraction}`} transform="rotate(-90 100 100)"/>
          {Array.from({length: 60}, (_, index) =>
            <line key={index} className="timer-graduation" x1="100" x2="100" y1="5"
              y2={index % 5 === 0 ? 20 : 13} transform={`rotate(${index * 6} 100 100)`}/>
          )}
          <path ref={hand} className="timer-hand" d="M98 107 L99 23 Q100 18 101 23 L102 107 Z"
            transform={`rotate(${minuteFraction * 360} 100 100)`}/>
          <circle className="timer-hub" cx="100" cy="100" r="5"/>
        </svg>
        <div className="project-timer-readout" role="timer" aria-label="Elapsed time">{formatElapsed(elapsed)}</div>
      </div>
      <footer>
        <button type="button" className="primary" disabled={disabled || saving} onClick={() => void change()}>{running ? 'Pause' : timer.elapsedMs ? 'Resume' : 'Start'}</button>
        <button type="button" className="secondary" disabled={disabled || saving || (!running && !timer.elapsedMs)} onClick={() => void change(true)}>Reset</button>
      </footer>
      {saving && <p role="status">Saving…</p>}
      {error && <p role="alert">Couldn’t save the timer. Please try again.</p>}
    </dialog>
  </>;
}
