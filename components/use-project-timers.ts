'use client';

import {writes} from '@/lib/background';
import {useCallback, useEffect, useRef, useState} from 'react';
import type {TimerState} from '@/lib/project-timer';

type Entry = {timer: TimerState; version: number};
type Entries = Record<string, Entry>;
type Command = Entry & {id: string; account: string};

export function useProjectTimers(email: string) {
  const account = email.toLowerCase();
  const prefix = 'rr-timer-pending/' + account + '/';
  const latest = useRef<Entries>({});
  const [entries, show] = useState<Entries>({});
  const submit = useRef<(cmd: Command) => void>(() => {});
  const observe = useCallback((id: string, entry: Entry) => {
    if (entry.version <= (latest.current[id]?.version ?? 0)) return;
    latest.current = {...latest.current, [id]: entry};
    show(latest.current);
  }, []);

  useEffect(() => {
    latest.current = {};
    show({});
    let closed = false;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const schedule = (cmd: Command, delay = 650) => {
      clearTimeout(timers.get(cmd.id));
      timers.set(cmd.id, setTimeout(async () => {
        timers.delete(cmd.id);
        try {
          await writes.wait('project:'+cmd.id);
          if(closed||latest.current[cmd.id]?.version!==cmd.version)return;
          const response = await fetch('/api/project-timer', {method: 'PUT',
            headers: {'Content-Type': 'application/json'}, body: JSON.stringify(cmd)});
          if (!response.ok) throw Error();
          const key = prefix + cmd.id;
          if (JSON.parse(localStorage.getItem(key) || 'null')?.version === cmd.version) localStorage.removeItem(key);
        } catch {
          if (!closed && latest.current[cmd.id]?.version === cmd.version) schedule(cmd, 5000);
        }
      }, delay));
    };
    const restore = (raw: string | null) => {
      if (!raw) return;
      try {
        const cmd: Command = JSON.parse(raw);
        if (cmd.account !== account || !cmd.timer || !Number.isSafeInteger(cmd.version)) return;
        if (cmd.version < (latest.current[cmd.id]?.version ?? 0)) return;
        observe(cmd.id, cmd);
        schedule(cmd);
      } catch {}
    };
    const sync = (event: StorageEvent) => {
      if (event.key?.startsWith(prefix)) restore(event.newValue);
    };
    window.addEventListener('storage', sync);
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) restore(localStorage.getItem(key));
    } catch {}
    submit.current = cmd => {
      observe(cmd.id, cmd);
      try {localStorage.setItem(prefix + cmd.id, JSON.stringify(cmd))} catch {}
      schedule(cmd);
    };
    return () => {
      closed = true;
      timers.forEach(clearTimeout);
      window.removeEventListener('storage', sync);
    };
  }, [account, prefix, observe]);

  function change(id: string, timer: TimerState) {
    const version = Math.max(Date.now() * 1000 + Math.floor(Math.random() * 1000), (latest.current[id]?.version ?? 0) + 1);
    submit.current({account, id, timer, version});
  }
  return {entries, change, observe};
}
