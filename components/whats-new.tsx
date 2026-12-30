'use client';
import {useEffect, useRef, useState} from 'react';
import {X} from 'lucide-react';
import type {ReleaseDigest} from '@/lib/releases';
import './whats-new.css';

export default function WhatsNew({enabled,onSettled}: {enabled: boolean;onSettled?:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null), requested = useRef(false);
  const [release, setRelease] = useState<ReleaseDigest | null>(null);
  useEffect(() => {
    if (!enabled || requested.current) return;
    let cancelled = false;
    const check = async () => {
      if (requested.current || document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) return;
      requested.current = true;
      try {
        const response = await fetch('/api/releases', {method: 'POST', cache: 'no-store'});
        if (!response.ok) {requested.current=false;return;}
        const data = await response.json() as {release: ReleaseDigest | null};
        setRelease(data.release);
        if (!data.release) onSettled?.();
      } catch {requested.current=false;}
    };
    void check();
    const interval=setInterval(() => {if (!cancelled) void check();}, 2000);
    return () => {cancelled=true;clearInterval(interval);};
  }, [enabled,onSettled]);
  useEffect(() => {
    if (enabled && release && !dialog.current?.open) dialog.current?.showModal();
    if (!enabled && dialog.current?.open) dialog.current.close();
  }, [enabled, release]);
  function dismiss() {dialog.current?.close();setRelease(null);onSettled?.();}
  if (!release) return null;
  return <dialog ref={dialog} className="whats-new-dialog" aria-labelledby="whats-new-title" onCancel={e=>{e.preventDefault();dismiss();}}>
    <button className="whats-new-close" type="button" aria-label="Close what's new" onClick={dismiss}><X size={20}/></button>
    <p className="whats-new-eyebrow" id="whats-new-title">WHAT’S NEW IN RECORD ROOM</p>
    <ul>{release.items.map(item=><li key={item.topic}><strong>{item.topic}</strong><br/>{item.text}</li>)}</ul>
    <button className="primary" type="button" onClick={dismiss}>Got it</button>
  </dialog>;
}
