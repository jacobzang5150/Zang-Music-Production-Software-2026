'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {artistNotesMaxLength,type ArtistNotesRecord} from '@/lib/artist-notes';
import './artist-notes.css';

type Draft={notes:string;revision:number};
const updateRecord=(previous:ArtistNotesRecord|null,next:ArtistNotesRecord)=>previous&&previous.revision>next.revision?previous:next;
const stamp=(date:string|null)=>date?new Date(date).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'';

export default function ArtistNotes({token,project}:{token:string;project:string}){
 const [record,setRecord]=useState<ArtistNotesRecord|null>(null),[draft,setDraft]=useState<Draft|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const inFlight=useRef(false);
 const load=useCallback(async(signal?:AbortSignal)=>{
  try{
   const r=await fetch('/api/artist-notes',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action:'read',token,project}),signal});
   if(!r.ok)throw Error(r.status===404?'This shared project is unavailable.':'Could not load notes. Try again.');
   const data=await r.json() as ArtistNotesRecord;
   if(!signal?.aborted){setRecord(prev=>updateRecord(prev,data));setError(prev=>prev==='Could not load notes. Try again.'?'':prev)}
  }catch(e){if(!signal?.aborted)setError((e as Error).message)}
 },[token,project]);
 useEffect(()=>{
  const controller=new AbortController();
  const refresh=()=>{if(document.visibilityState==='visible'&&!inFlight.current)void load(controller.signal)};
  refresh();const timer=setInterval(refresh,20000);document.addEventListener('visibilitychange',refresh);
  return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[load]);
 const dirty=!!draft&&draft.notes!==record?.notes;
 const conflict=!!draft&&!!record&&draft.revision!==record.revision&&draft.notes!==record.notes;
 useEffect(()=>{
  if(!dirty)return;
  const protect=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};
  window.addEventListener('beforeunload',protect);return()=>window.removeEventListener('beforeunload',protect);
 },[dirty]);
 async function save(){
  if(!draft||!record||!dirty||conflict||inFlight.current)return;
  const sent=draft;inFlight.current=true;setSaving(true);setError('');setSaved(false);
  try{
   const r=await fetch('/api/artist-notes',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action:'save',token,project,notes:sent.notes,revision:sent.revision})});
   if(!r.ok&&r.status!==409)throw Error(r.status===404?'This shared project is unavailable.':'Could not save. Your draft is still here.');
   const data=await r.json() as ArtistNotesRecord;
   setRecord(prev=>updateRecord(prev,data));
   if(r.status!==409){
    setDraft(latest=>latest===sent?null:latest&&latest.revision===sent.revision?{...latest,revision:data.revision}:latest);
    setSaved(true);
   }
  }catch(e){setError((e as Error).message)}
  finally{inFlight.current=false;setSaving(false)}
 }
 return <section className="artist-notes-block" aria-labelledby="artist-notes-heading">
  <h2 id="artist-notes-heading">Artist notes</h2>
  <div className="artist-notes-card">
   <label htmlFor="artist-notes-input" className="artist-notes-caption">Share notes, feedback, or revision requests with your producer. Anyone with this project link can view and edit these notes.</label>
   {!record?<div className="artist-notes-footer">{error?<><span role="alert">{error}</span><button type="button" className="secondary" onClick={()=>void load()}>Retry</button></>:<span role="status">Loading notes…</span>}</div>:<>
    <textarea id="artist-notes-input" rows={5} maxLength={artistNotesMaxLength} value={draft?.notes??record.notes} placeholder="Write your notes here…" onChange={e=>{const notes=e.target.value;setDraft(prev=>({notes,revision:prev?.revision??record.revision}));setSaved(false);setError('')}}/>
    {conflict&&<div className="artist-notes-conflict"><strong>These notes have changed since you started editing.</strong><div className="artist-notes-saved-copy">{record.notes||'No saved notes.'}</div><div className="artist-notes-conflict-actions"><button type="button" className="secondary" onClick={()=>{setDraft(null);setError('')}}>Use saved notes</button><button type="button" className="secondary" onClick={()=>setDraft(prev=>prev?{...prev,revision:record.revision}:null)}>Keep my draft</button></div></div>}
    <div className="artist-notes-footer"><span role="status" aria-live="polite">{error|| (saving?'Saving…':dirty?'Unsaved changes':saved?'Saved':record.updatedAt?'Last updated '+stamp(record.updatedAt):'')}</span><button type="button" className="primary" onClick={()=>void save()} disabled={!dirty||saving||conflict}>Save notes</button></div>
   </>}
  </div>
 </section>;
}

export function OwnerArtistNotes({project}:{project:string}){
 const [record,setRecord]=useState<ArtistNotesRecord|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  const refresh=async()=>{
   if(document.visibilityState!=='visible')return;
   try{
    const r=await fetch('/api/artist-notes?project='+encodeURIComponent(project),{cache:'no-store',signal:controller.signal});
    if(!r.ok)throw Error('Could not load artist notes.');
    const record=await r.json() as ArtistNotesRecord;
    if(!controller.signal.aborted){setRecord(record);setFailed(false)}
   }catch{if(!controller.signal.aborted)setFailed(true)}
  };
  void refresh();const timer=setInterval(refresh,20000);document.addEventListener('visibilitychange',refresh);
  return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[project]);
 if(!record?.notes&&!failed)return null;
 return <section className="artist-notes-block owner-artist-notes"><h2>Artist notes</h2><div className="artist-notes-card">
  {record?.notes&&<div className="artist-notes-saved-copy">{record.notes}</div>}
  <div className="artist-notes-caption">{failed?'Could not refresh artist notes. Retrying…':record?.updatedAt?'Last updated '+stamp(record.updatedAt):''}</div>
 </div></section>;
}
