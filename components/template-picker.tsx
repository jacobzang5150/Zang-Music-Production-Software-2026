'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronDown,MoreHorizontal,Check} from 'lucide-react';
type Props={names:string[];selection:string;defaultName:string;busy:boolean;choose:(key:string)=>void;act:(action:'default'|'delete',name:string)=>Promise<void>};
export default function TemplatePicker({names,selection,defaultName,busy,choose,act}:Props){
 const [open,setOpen]=useState(false),[context,setContext]=useState<string|null>(null),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const rows=[{key:'generic',label:'Generic'},{key:'current',label:'Current'},...names.map(label=>({key:'saved:'+label,label}))];
 function close(){setOpen(false);setContext(null)}
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))close()};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside)},[open]);
 return <div className="rr-picker" ref={root} onKeyDown={e=>{if(open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close();trigger.current?.focus()}}}>
 <button type="button" ref={trigger} disabled={busy} aria-label="Select budget template" aria-expanded={open} onClick={()=>{setContext(null);setOpen(!open)}}>{rows.find(r=>r.key===selection)?.label||'Generic'} <ChevronDown size={15}/></button>
 {open&&<div className="rr-picker-list">{rows.map(r=>{const saved=r.key.startsWith('saved:');return <div key={r.key} onContextMenu={e=>{if(saved){e.preventDefault();setContext(r.label)}}}><div className="rr-picker-row"><button type="button" onClick={()=>{choose(r.key);close();trigger.current?.focus()}}>{r.label}{(saved||r.key==='generic')&&defaultName===r.label&&<Check size={14} aria-label="Default"/>}</button>{saved&&<button type="button" aria-label={'Actions for '+r.label} aria-expanded={context===r.label} onClick={()=>setContext(context===r.label?null:r.label)}><MoreHorizontal size={16}/></button>}</div>
 {saved&&context===r.label&&<div className="rr-picker-actions">{(['default','delete'] as const).map(action=><button type="button" key={action} onClick={()=>{close();void act(action,r.label);trigger.current?.focus()}}>{action==='default'?'Make default':'Delete'}</button>)}</div>}</div>})}</div>}</div>
}
