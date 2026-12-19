'use client';
import {useEffect,useRef,useState} from 'react';
import './payment-bell.css';
import {useStudio} from './record-room';
import YearRecap from './year-recap';
import {Bell,ArrowUpRight,MessageSquareText} from 'lucide-react';
import {useArtistNoteNotifications} from './use-artist-note-notifications';
import {paymentStatus,type Project} from '@/lib/projects';
export default function PaymentBell({projects,today,onOpen}:{projects:Project[];today:Date;onOpen:(id:string)=>void}){
 const projectFirst=useStudio().settings.cardPrimary==='project';
 const [recap,setRecap]=useState<number|null>(null);const year=today.getFullYear()-(today.getMonth()===11&&today.getDate()===31?0:1);
 const details=useRef<HTMLDetailsElement>(null);
 const artistNotes=useArtistNoteNotifications();
 useEffect(()=>{const close=(event:PointerEvent)=>{if(details.current&&!details.current.contains(event.target as Node))details.current.open=false};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);
 const overdue=projects.filter(p=>paymentStatus(p,today).state==='overdue').sort((a,b)=>a.deliveredAt!.localeCompare(b.deliveredAt!));
 const count=overdue.length+artistNotes.unread.length;
 return <>{recap&&<YearRecap year={recap} close={()=>setRecap(null)}/>}<details className="notification-menu" ref={details} onToggle={e=>artistNotes.toggle(e.currentTarget.open)} onKeyDown={e=>{if(e.key==='Escape'&&details.current)details.current.open=false}}><summary aria-label={`Notifications: ${count} alerts`}><Bell size={20}/>{count>0&&<span className="bell-count">{count}</span>}</summary><div className="notification-panel"><h3>Notifications</h3>{artistNotes.visible.map(note=><button key={note.id} type="button" className="artist-note-notification" onClick={()=>{artistNotes.acknowledge([note]);if(details.current)details.current.open=false;artistNotes.toggle(false);onOpen(note.projectId)}}><span><strong>{projectFirst?note.project:note.client}</strong><small>{projectFirst?note.client:note.project}</small><em><MessageSquareText size={13}/> Artist notes updated</em><small>{new Date(note.updatedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</small></span><ArrowUpRight size={17}/></button>)}{year>=2026&&<button onClick={()=>{if(details.current)details.current.open=false;setRecap(year)}}><span><strong>Your {year} year in Record Room</strong><small>Open your annual recap</small></span><ArrowUpRight size={17}/></button>}{overdue.length===0?<p>{artistNotes.visible.length===0?'No overdue payments or new artist notes.':'No overdue payments.'}</p>:overdue.map(p=><button key={p.id} onClick={()=>{if(details.current)details.current.open=false;onOpen(p.id)}}><span><strong>{projectFirst?p.name:p.client}</strong><small>{projectFirst?p.client:p.name}</small><em>Unpaid · delivered {new Date(p.deliveredAt!).toLocaleDateString()}</em></span><ArrowUpRight size={17}/></button>)}</div></details></>;
}
