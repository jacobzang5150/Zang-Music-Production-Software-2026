'use client';
import {recordUsage} from '@/lib/usage-browser';
import {OwnerArtistNotes} from '@/components/artist-notes';
import {useProjectTemplates} from '@/components/use-project-templates';
import DriveUploadProgress from '@/components/drive-upload-progress';
import {useWorkspaceNavigation} from '@/components/use-workspace-navigation';
import {projectClientRoute,routeHash,workspaceLabels,type WorkspaceView,type WorkspaceRoute} from '@/lib/navigation';
import ClientPicker from '@/components/client-picker';
import StageWeight from '@/components/stage-weight';
import StageDeadline from '@/components/stage-deadline';
import SongOrderMenu from '@/components/song-order';
import {orderedSongs,type SongOrder} from '@/lib/song-order';
import NextSessionCards from '@/components/next-session-cards';
import SortableStages from '@/components/sortable-stages';
import DeliveryPanel from '@/components/delivery-panel';
import InstrumentPicker from '@/components/instrument-picker';
import DeliverablesLink,{DriveIcon} from '@/components/deliverables-link';
import {useDriveNames} from '@/components/use-drive-names';
import {useDriveFolders} from '@/components/use-drive-folders';
import DriveWindow from '@/components/drive-window';
import ActiveTimers from '@/components/active-timers';
import {useProjectTimers} from '@/components/use-project-timers';
import ProjectTimer from '@/components/project-timer';
import ProjectShare from '@/components/project-share';
import ProjectBudget from '@/components/project-budget';
import ProjectNotes from '@/components/project-notes';
import PaymentBell from '@/components/payment-bell';
import YearlyWrapped from '@/components/yearly-wrapped';
import {writes} from '@/lib/background';
import CompletionHistory from '@/components/completion-history';
import {type Client} from '@/lib/clients';
import Clients from '@/components/clients';
import ProjectGraphs from '@/components/project-graphs';
import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import RecordRoom,{useStudio} from '@/components/record-room';
import {Settings,Mic,Plus,SlidersHorizontal,ArrowUpRight,Disc3,LayoutGrid,ListOrdered,ChevronRight,X,Trash2,Music2,Search,ArrowLeft,Clock3,AudioLines,Users,ChartNoAxesColumnIncreasing,Guitar} from 'lucide-react';
import {Project,ProjectSchema,instrumentName,progress,songProgress,daysLeft,rankProjects,adjustStageWeight,removeStage,newOverdub,newProject,startDateLabel,deadlineLabel,paymentStatus,paymentStatusLabel,isSettled,matchesProjectFilter,compareCompletedProjects,completionTime} from '@/lib/projects';
type RecordProject=Project&{revision:number;createdAt?:string|null};
const uid=()=>crypto.randomUUID();
const fresh=newProject;
const pct=(n:number)=>Math.round(n);
function Meter({value}:{value:number}){return <div className="meter" role="progressbar" aria-valuenow={pct(value)} aria-valuemin={0} aria-valuemax={100}><i style={{width:`${value}%`}}/></div>}
function Due({p}:{p:Project}){if(p.onHold)return <span>Deadline paused</span>;if(!p.deadline)return <span>No deadline</span>;const d=daysLeft(p);return <span className={d<0&&!p.deliveredAt?'late':''}>{d<0?`${-d}d overdue`:d===0?'Due today':`${d}d left`}</span>}
export default function Home(){return <RecordRoom><Workspace/></RecordRoom>}
function Workspace(){const studio=useStudio();const [projects,setProjects]=useState<RecordProject[]>([]),[loaded,setLoaded]=useState(false),[error,setError]=useState(''),[filter,setFilter]=useState('Ongoing'),[query,setQuery]=useState(''),[draft,setDraft]=useState<RecordProject|null>(null),[formError,setFormError]=useState(''),[explain,setExplain]=useState(false);const [notesDirty,setNotesDirty]=useState(false);const pendingNotes=useRef<string|null>(null);const notesChanged=useCallback((dirty:boolean,value:string)=>{pendingNotes.current=dirty?value:null;setNotesDirty(dirty)},[]);const [today,setToday]=useState(new Date());useEffect(()=>{const t=setInterval(()=>setToday(new Date()),60000);return()=>clearInterval(t)},[]);
const [clientDirty,setClientDirty]=useState(false);
const timers=useProjectTimers(studio.accountEmail);
const templates=useProjectTemplates(draft,setDraft);
const [requestedTimer,setRequestedTimer]=useState<string|null>(null);
const timerOpened=useCallback(()=>setRequestedTimer(null),[]);
const [driveOpen,setDriveOpen]=useState(false);
const [songOrders,setSongOrders]=useState<Record<string,SongOrder>>({});
useSyncExternalStore(writes.subscribe,writes.snapshot,()=>0);
const saving=writes.pending('project:');
const edits=useRef(new Map<string,RecordProject>());
const generation=useRef(0);
const driveSync=useDriveFolders(projects,!studio.settings.autoFolders||!loaded||saving||!!draft||notesDirty,saved=>setProjects(prev=>prev.map(p=>!edits.current.has(p.id)&&p.id===saved.id&&p.revision<=saved.revision?saved:p)),studio.settings.folders,studio.settings.publicFolders);
const driveNameError=useDriveNames(projects,!studio.settings.autoFolders||!loaded||saving||!!draft||notesDirty,saved=>setProjects(prev=>prev.map(p=>!edits.current.has(p.id)&&p.id===saved.id&&p.revision<=saved.revision?saved:p)));

const {view,selected,navigate:changeRoute}=useWorkspaceNavigation(()=>{

 if(clientDirty&&!confirm('Discard unsaved client details and leave this page?'))return false;
 setClientDirty(false);
 flushNotes();
 setNotesDirty(false);pendingNotes.current=null;
 if(draft&&!confirm('Discard unsaved form changes and leave this page?'))return false;
 setDraft(null);return true;
});
useEffect(()=>{recordUsage(({'Projects':'home','Work queue':'queue','Leads':'clients','Graphs':'graphs'} as const)[view])},[view]);
function navigate(next:WorkspaceRoute,replace=false){if(clientDirty&&(next.view!==view||next.selected!==selected)&&!confirm('Discard unsaved client details and leave this page?'))return;if(next.selected!==selected||next.view!==view)flushNotes();setClientDirty(false);changeRoute(next,replace)}
useEffect(()=>{if(!draft&&!notesDirty&&!clientDirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[!!draft,notesDirty,clientDirty]);
async function reload(){if(writes.pending('project:'))return;const seq=++generation.current;setError('');try{const r=await fetch('/api/projects');if(!r.ok)throw new Error(r.status===401?'Please sign in to access your studio.':'Could not load projects. Try again.');const rows=await r.json() as (RecordProject & {timerVersion?:number})[];if(seq!==generation.current)return;for(const row of rows)if(row.timer && row.timerVersion)timers.observe(row.id,{timer:row.timer,version:row.timerVersion});setProjects(rows);}catch(e){setError((e as Error).message)}finally{setLoaded(true)}}useEffect(()=>{reload();const refresh=()=>{if(document.visibilityState==='visible'&&!editing.current)reload()};document.addEventListener('visibilitychange',refresh);return()=>document.removeEventListener('visibilitychange',refresh)},[]);
useEffect(()=>{if(!draft)return;const previous=document.activeElement as HTMLElement|null;const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(templates.open)templates.done();else setDraft(null)};if(e.key==='Tab'){const nodes=Array.from(document.querySelectorAll<HTMLElement>('.modal button:not(:disabled), .modal input:not(:disabled), .modal select:not(:disabled)')).filter(node=>node.getClientRects().length>0);const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}};document.addEventListener('keydown',handler);const overflow=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.removeEventListener('keydown',handler);document.body.style.overflow=overflow;previous?.focus()}},[!!draft,templates.open,templates.busy]);
function flushNotes(){
 if(current&&pendingNotes.current!==null)void save(current,false,undefined,true);
}
async function save(p:RecordProject,close=false,afterSave?:()=>Promise<boolean>,stay=false){
 if(p.id===selected&&pendingNotes.current!==null){
  p={...p,notes:pendingNotes.current};pendingNotes.current=null;setNotesDirty(false);
 }
 const previous=projects.find(row=>row.id===p.id);
 if(close&&previous)p={...p,revision:previous.revision,notes:notesDirty?p.notes:previous.notes};
 const key='project:'+p.id;
 const newClient=close&&!p.clientId&&!(previous?.client===p.client&&edits.current.has(p.id));
 const clientKey=newClient?uid():"";
 let clientSaved=!newClient;
 generation.current++;
 edits.current.set(p.id,p);
 setFormError('');
 setProjects(old=>old.some(row=>row.id===p.id)?old.map(row=>row.id===p.id?p:row):[...old,p]);
 writes.enqueue(key,async revision=>{
  if(!clientSaved){
   const response=await fetch('/api/clients',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:clientKey,name:p.client,revision:0})});
   const client=await response.json() as Client&{error?:string};
   if(!response.ok)throw Error(client.error||'Could not save client');
   clientSaved=true;
   clientIds.current.set(p.id,{name:p.client,id:client.id});
  }
  const client=clientIds.current.get(p.id);
  if(p.clientId&&close)await writes.wait('client');
  const body={...p,revision:revision??p.revision,clientId:p.clientId||(client?.name===p.client?client.id:undefined)};
  const r=await fetch('/api/projects',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const saved=await r.json() as RecordProject & {error?:string;invoiceError?:string};
  if(!r.ok)throw Error(p.name+' — '+(saved.error||'Could not save project'));
  if(saved.invoiceError)setError(saved.invoiceError);
  if(edits.current.get(p.id)===p){
   edits.current.delete(p.id);clientIds.current.delete(p.id);
   setProjects(old=>old.map(row=>row.id===p.id?saved:row));
  }
  return saved.revision;
 });
 const action=generation.current;
 if(stay)return true;
 if(close){setDraft(null);navigate({view:'Projects',selected:p.id})}
 else if(afterSave){
  const route=location.hash;
  void afterSave().then(done=>{if(done&&location.hash===route&&generation.current===action&&!editing.current){setFilter('Ongoing');navigate({view:'Projects',selected:null},true)}});
 }else if(view==='Work queue'&&p.deliveredAt)navigate({view:'Work queue',selected:null},true);
 else if(isSettled(p)&&filter!=='Completed')navigate({view:'Projects',selected:null},true);
 return true;
}
const clientIds=useRef(new Map<string,{name:string;id:string}>());
const editing=useRef(false);editing.current=!!draft;
function saveForm(p:RecordProject){void save(p,true)}
function removeProject(p:RecordProject){
 if(!confirm('Permanently delete this project and all song progress?'))return;
 generation.current++;pendingNotes.current=null;setNotesDirty(false);
 const revision=projects.find(row=>row.id===p.id)?.revision??p.revision;
 setProjects(old=>old.filter(row=>row.id!==p.id));setDraft(null);navigate({view,selected:null});
 writes.enqueue('project:'+p.id,async latest=>{
  const r=await fetch('/api/projects',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:p.id,revision:latest??revision})});
  if(!r.ok)throw Error((await r.json() as {error:string}).error);
 });
}
const weightCompletion=studio.settings.queueCompletionWeight;
const queue=rankProjects(projects,today,weightCompletion) as RecordProject[],nextSession=queue.find(p=>!p.onHold && progress(p)<100),active=projects.filter(p=>!p.deliveredAt),current=projects.find(p=>p.id===selected);const shown=view==='Work queue'?queue:projects.filter(p=>matchesProjectFilter(p,filter)&&`${p.name} ${p.client}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(!!a.onHold)-Number(!!b.onHold)||(filter==='Ongoing'?Number(!!a.deliveredAt)-Number(!!b.deliveredAt):0)||(filter==='Completed'?compareCompletedProjects(a,b):(a.deadline||'9999-12-31').localeCompare(b.deadline||'9999-12-31')||a.client.localeCompare(b.client)));
useEffect(()=>{
 if(!draft||!window.visualViewport)return;
 const viewport=window.visualViewport;
 const update=()=>{document.documentElement.style.setProperty('--dialog-height',viewport.height+'px');document.documentElement.style.setProperty('--dialog-top',viewport.offsetTop+'px')};
 update();viewport.addEventListener('resize',update);viewport.addEventListener('scroll',update);
 return()=>{viewport.removeEventListener('resize',update);viewport.removeEventListener('scroll',update);document.documentElement.style.removeProperty('--dialog-height');document.documentElement.style.removeProperty('--dialog-top')};
},[!!draft]);
useEffect(()=>{
 const viewport=window.visualViewport;
 const mobile=window.matchMedia('(max-width:900px) and (any-pointer:coarse)');
 let fullHeight=viewport?.height??window.innerHeight;
 let frame=0;
 const update=()=>{
  const height=viewport?.height??window.innerHeight;
  if(!viewport||viewport.scale===1)fullHeight=Math.max(fullHeight,height);
  const focused=document.activeElement;
  const editing=focused instanceof HTMLElement&&(focused.isContentEditable||focused.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="file"])'));
  const open=mobile.matches&&editing&&(!viewport||Math.abs(viewport.scale-1)<.05)&&fullHeight-height>120;
  document.documentElement.classList.toggle('mobile-keyboard-open',!!open);
 };
 const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)};
 const rotate=()=>{fullHeight=viewport?.height??window.innerHeight;schedule()};
 viewport?.addEventListener('resize',schedule);window.addEventListener('resize',schedule);
 document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);
 window.addEventListener('orientationchange',rotate);mobile.addEventListener('change',schedule);
 return()=>{cancelAnimationFrame(frame);viewport?.removeEventListener('resize',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);window.removeEventListener('orientationchange',rotate);mobile.removeEventListener('change',schedule);document.documentElement.classList.remove('mobile-keyboard-open')};
},[]);
useEffect(()=>{window.scrollTo({top:0,behavior:'instant'})},[view,selected]);
function edit(p:RecordProject){generation.current++;setDraft(structuredClone(p));setFormError('')}
const projectFirst=studio.settings.cardPrimary==='project';
const clientLink=current&&<a href={routeHash(projectClientRoute(current))} title="View client profile" style={{color:'inherit',textDecoration:'none'}} onClick={event=>{
 if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();navigate(projectClientRoute(current));
}}>{current.client}</a>;
return <div className="shell"><aside><a href="#/home" aria-label="Record Room Home" onClick={e=>{e.preventDefault();navigate({view:'Projects',selected:null})}} className="brand"><img src="/record-room.webp" alt="Record Room"/></a><div className="workspace">YOUR WORKSPACE</div><nav aria-label="Workspace navigation">{[['Projects',LayoutGrid],['Work queue',ListOrdered],['Graphs',ChartNoAxesColumnIncreasing],['Leads',Users]].map(([label,Icon])=>{const I=Icon as typeof LayoutGrid;return <button aria-label={workspaceLabels[label as WorkspaceView]} aria-current={view===label?'page':undefined} key={String(label)} className={view===label?'nav active':'nav'} onClick={()=>{navigate({view:label as WorkspaceView,selected:null})}}><I size={18}/>{workspaceLabels[label as WorkspaceView]}<span>{label==='Projects'?projects.filter(p=>!isSettled(p)).length:label==='Work queue'?active.length:''}</span></button>})}</nav><ActiveTimers projects={projects.map(p=>timers.entries[p.id]?{...p,timer:timers.entries[p.id].timer}:p)} onOpen={id=>{navigate({view:'Projects',selected:id});setRequestedTimer(id)}}/><div className="profile"><div className="avatar" role="img" aria-label="Profile picture">{studio.settings.avatar?<img alt="" src={studio.settings.avatar}/>:((studio.settings.first[0]||'')+(studio.settings.last[0]||'')).toUpperCase()}</div><div className="profile-name">{studio.settings.first} {studio.settings.last}<small>Personal workspace</small></div><button className="rr-gear" aria-label="Settings" onClick={studio.edit}><Settings size={20}/></button></div></aside>
<main><header><button className="rr-mobile-gear" aria-label="Settings" onClick={studio.edit}><Settings size={18}/></button><div className="breadcrumb">Workspace <ChevronRight size={13}/> <span>{workspaceLabels[view]}</span></div><div className="header-actions"><DriveUploadProgress onOpen={()=>setDriveOpen(true)}/><span className="date">{today.toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'})}</span><YearlyWrapped key={studio.accountEmail} enabled={studio.workspaceOpen} autoEnabled={studio.recapAutoEnabled}/><button className="drive-connection rr-drive-icon" title="Google Drive" aria-label="Open Google Drive" onClick={()=>setDriveOpen(true)}><DriveIcon/></button><CompletionHistory projects={projects} currentProjectId={current?.id}/><PaymentBell projects={projects} today={today} onOpen={id=>{navigate({view:'Projects',selected:id})}}/></div></header><div className="content">{error&&<div className="error">{error} <button onClick={reload}>Reload</button> <a href="/" target="_top">Sign in</a></div>}
{view==='Leads'?<Clients selected={selected} projects={projects} projectsLoaded={loaded} projectError={!!error} onProject={id=>navigate({view:'Projects',selected:id})} onOpen={id=>navigate({view:'Leads',selected:id})} onBack={removed=>{if(removed){setClientDirty(false);changeRoute({view:'Leads',selected:null},true)}else navigate({view:'Leads',selected:null})}} onDirtyChange={setClientDirty}/>:view==='Graphs'?<ProjectGraphs projects={projects} loaded={loaded} onOpen={id=>{navigate({view:'Projects',selected:id})}}/>:selected&&!current?<div className="empty"><h2>{loaded?'Project unavailable':'Loading project…'}</h2>{loaded&&<><p>This project may have been deleted.</p><button className="secondary" onClick={()=>navigate({view,selected:null})}>Back to Home</button></>}</div>:current?<><button className="back" onClick={()=>navigate({view,selected:null})}><ArrowLeft size={16}/> Back to Home</button><div className={'title-row project-heading'+(current.onHold?' is-on-hold':'')}><div className="project-identity"><div className="eyebrow">{current.type}</div><h1>{projectFirst?current.name:clientLink}</h1><p>{projectFirst?clientLink:current.name}</p></div><div className="project-notes-tools"><ProjectNotes key={current.id} notes={current.notes||''} busy={false} onDirtyChange={notesChanged} onSave={notes=>save({...current,notes},false,undefined,true)}/><div className="project-icon-actions"><DeliverablesLink key={current.id+'-drive'} url={current.deliverablesUrl||''} busy={false} syncRunning={driveSync.running} syncError={driveNameError||driveSync.errors[0]} onRetry={driveSync.retry} onSave={deliverablesUrl=>save({...current,deliverablesUrl},false,undefined,true)}/><ProjectBudget key={current.id+'-budget'} project={current}/><button type="button" className="project-edit-icon" onClick={()=>edit(current)} aria-label={current.type==='Overdub'?'Edit overdub':'Edit project'} title={current.type==='Overdub'?'Edit overdub':'Edit project'}><SlidersHorizontal size={21}/></button><ProjectShare key={current.id+'-share'} project={current}/><ProjectTimer requested={requestedTimer===current.id} onOpened={timerOpened} key={current.id} name={current.name} timer={timers.entries[current.id]?.timer ?? current.timer} onSave={timer=>timers.change(current.id,timer)}/></div></div></div>{progress(current)>=99.9999&&<DeliveryPanel key={current.id} project={current} busy={false} today={today} onChange={(p,afterSave)=>save(p,false,afterSave)}/>}<div className="detail-meta"><span><Clock3 size={16}/> {deadlineLabel(current)}{current.deadline&&<> · <Due p={current}/></>}</span><span>{current.type==='Overdub'?instrumentName(current):`${current.songs.length} ${current.songs.length===1?'song':'songs'}`}</span>{current.songs.length>1&&<SongOrderMenu key={current.id} value={songOrders[current.id]||'track'} onChange={order=>setSongOrders(prev=>({...prev,[current.id]:order}))}/>}<strong>{pct(progress(current))}% complete</strong></div><Meter value={progress(current)}/><div className="song-list">{orderedSongs(current,songOrders[current.id]||'track').map(({song:s,number})=><section className="song" key={s.id}><div className="song-head"><span className="track-number">{String(number).padStart(2,'0')}</span><h3>{s.name}</h3><strong>{pct(songProgress(current,s))}%</strong></div><Meter value={songProgress(current,s)}/><SortableStages stages={current.stages} onChange={stages=>save({...current,stages})}>{t=><div><label key={t.id} className={s.completed.includes(t.id)?'stage checked':'stage'}><input type="checkbox" checked={s.completed.includes(t.id)} onChange={()=>save({...current,songs:current.songs.map(x=>x.id===s.id?{...x,completed:x.completed.includes(t.id)?x.completed.filter(id=>id!==t.id):[...x.completed,t.id]}:x)})}/><span>{t.name}<small>{t.weight}% of song</small>{t.deadline&&<small className={Date.parse(t.deadline)<today.getTime()&&!s.completed.includes(t.id)?'late':''}>Due {new Date(t.deadline).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</small>}</span></label>
 {(t.substages||[]).map(child=><label key={child.id} className={'substage-row stage'+(s.completed.includes(child.id)?' checked':'')}>
  <input type="checkbox" checked={s.completed.includes(child.id)} onChange={()=>save({...current,songs:current.songs.map(song=>song.id===s.id?{...song,completed:song.completed.includes(child.id)?song.completed.filter(id=>id!==child.id):[...song.completed,child.id]}:song)})}/>
  <span>{child.name}{child.deadline&&<small className={Date.parse(child.deadline)<today.getTime()&&!s.completed.includes(child.id)?'late':''}>Due {new Date(child.deadline).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</small>}</span>
 </label>)}</div>}</SortableStages></section>)}</div>{progress(current)<99.9999&&<DeliveryPanel key={current.id} project={current} busy={false} today={today} onChange={(p,afterSave)=>save(p,false,afterSave)}/>}<OwnerArtistNotes key={current.id+'-artist-notes'} project={current.id}/></>:<><div className="title-row"><div>{view==='Projects'?<h1>Studio Workspace</h1>:<><div className="eyebrow">STUDIO WORKSPACE</div><h1>{workspaceLabels[view]}</h1></>}<p>{view==='Projects'?'Production projects and overdubs, all in one place.':'Your next sessions, ranked by urgency.'}</p></div><div className="project-actions">{(studio.settings.orientation==='overdub'?['overdub','project']:['project','overdub']).map((kind,i)=><button key={kind} className={i===0?'primary':'secondary'} onClick={()=>{setDraft(kind==='project'?fresh():newOverdub());setFormError('')}}>{kind==='project'?<><Mic size={18}/> New project</>:<><Guitar size={18}/> New overdub</>}</button>)}</div></div><div className="stats"><div><span>Active projects</span><strong>{active.length.toString().padStart(2,'0')}</strong><small>Records in the making</small><Disc3 className="stat-icon"/></div><div><span>Songs in progress</span><strong>{active.reduce((n,p)=>n+p.songs.filter(s=>songProgress(p,s)<100).length,0).toString().padStart(2,'0')}</strong><small>Every track, every stage</small><AudioLines className="stat-icon"/></div><div><span>Due this week</span><strong>{active.filter(p=>daysLeft(p)<=7).length.toString().padStart(2,'0')}</strong><small>{active.filter(p=>daysLeft(p)<0).length} overdue projects</small><Clock3 className="stat-icon"/></div></div>
{view==='Work queue'&&<NextSessionCards project={nextSession} projects={projects} now={today} onOpen={id=>navigate({view,selected:id})}/>}
<div className="list-top"><div className="tabs">{view==='Projects'?['Ongoing','Awaiting payment','Completed'].map(f=><button className={filter===f?'chosen':''} onClick={()=>setFilter(f)} key={f}>{f}</button>):<h2 className="session-order-heading">Session order</h2>}</div>{view==='Projects'&&<div className="search"><Search size={16}/><input aria-label="Search projects or clients" placeholder="Search projects or clients…" value={query} onChange={e=>setQuery(e.target.value)}/></div>}</div>{view==='Work queue'&&<div className="queue-info">
  <button type="button" aria-expanded={explain} aria-controls="queue-order-explanation" onClick={()=>setExplain(!explain)}>
    How is this ordered? <SlidersHorizontal size={14}/>
  </button>
  <div id="queue-order-explanation" hidden={!explain}>
    <p>Overdue projects come first, and projects on hold go to the bottom. Within each group, these factors determine what moves up the Queue.</p>
    <ul>
      <li><strong>Deadline.</strong> Work due sooner gets more weight. A project without a deadline is ranked as if it were due in 30 days.</li>
      <li><strong>Number of songs.</strong> Projects with more songs get extra weight because they usually take longer to finish. If an album and a single are both due in 10 days and have the same priority and completion, the album comes first.</li>
      <li><strong>Priority.</strong> Setting a higher priority gives a project a boost.</li>
      <li><strong>Completion.</strong> {weightCompletion
        ? 'Projects closer to being finished get a boost. For projects with multiple songs, the Queue uses the average completion across those songs.'
        : 'Completion weighting is off in Settings. Deadlines, song count, and priority determine what moves up.'}</li>
    </ul>
    <p>If two projects have the same ranking score, the earlier deadline comes first. A project leaves the Queue when you mark it Delivered.</p>
  </div>
</div>}
{!loaded?<div className="empty">Loading your studio…</div>:shown.length===0?<div className="empty"><div className="empty-icon"><Music2 size={29}/></div><h2>{query?'No matching projects':projects.length?'A clean slate.':'No projects yet.'}</h2><p>{query?'Try another project or client name.':projects.length?'No projects in this view.':'Add your first client project and turn the big picture into small, finishable steps.'}</p>{!projects.length&&<button className="secondary" onClick={()=>{setDraft(fresh());setFormError('')}}><Plus size={16}/> Create your first project</button>}</div>:<div className="project-grid">{shown.map((p,i)=><button className={'project-card'+(p.onHold?' is-on-hold':'')} key={p.id} onClick={()=>navigate({view,selected:p.id})}><div className="card-heading"><div className="card-names"><h2>{projectFirst?p.name:p.client}</h2><div className="project-name">{projectFirst?p.client:p.name}</div></div><div className="card-top"><span className="type">{p.onHold?'On hold':p.type}</span><span className={'cover cover-'+(p.type==='LP'?'blue':p.type==='EP'?'orange':p.type==='Overdub'?'green':'purple')}>{p.type==='Overdub'?<Guitar size={27}/>:<Disc3 size={27}/>}</span></div></div><p>{p.type==='Overdub'?instrumentName(p):`${p.songs.length} ${p.songs.length===1?'song':'songs'}`} <b>·</b> {p.stages.length} stages {view==='Work queue'&&`· #${i+1} in queue`}</p><div className="progress-label"><span>{p.deliveredAt?(p.paymentReceivedAt?'Paid':'Delivered'):progress(p)>=99.9999?'Ready to deliver':'Project progress'}</span><strong>{pct(progress(p))}%</strong></div><Meter value={progress(p)}/>{isSettled(p)?<div className="card-bottom"><span>Started {startDateLabel(p)}, completed {new Date(completionTime(p)).toLocaleDateString()}</span></div>:<>{p.deliveredAt?<><div className={'payment-card-status '+(paymentStatus(p,today).state==='overdue'?'late':'')}>{paymentStatusLabel(paymentStatus(p,today))}</div><div className="card-bottom"><span><Clock3 size={13}/> Delivered {new Date(p.deliveredAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</span><ArrowUpRight size={16} style={{marginLeft:'auto',flexShrink:0}}/></div></>:<div className="card-bottom"><span><Clock3 size={13}/> {deadlineLabel(p,{month:'short',day:'numeric'})}</span>{p.deadline&&<Due p={p}/>}<ArrowUpRight size={16}/></div>}</>}</button>)}</div>}<footer><span className="online"/> {loaded&&!error?'Connected to your studio':'Connecting to your studio'} <span>© RECORD ROOM 2026</span></footer></>}
</div></main>
{driveOpen&&<DriveWindow clientDirectory url="" onClose={()=>setDriveOpen(false)} onLinkChange={async()=>false} managed syncRunning={driveSync.running} syncError={driveNameError||driveSync.errors[0]} onRetry={driveSync.retry}/>}{draft&&<div className="overlay"><section className={'modal'+(templates.open?' project-template-editor':'')} data-editing={draft.revision>0} role="dialog" aria-modal="true" aria-labelledby="form-title"><form onSubmit={e=>{e.preventDefault();if(templates.open){if(templates.naming==='rename')void templates.rename();else void templates.save(templates.naming==='copy'||!templates.selection);return}const submitted=(draft.type==='Single'||draft.type==='Overdub')?{...draft,songs:[{...draft.songs[0],name:draft.name.trim()}]}:draft;const parsed=ProjectSchema.safeParse(submitted);if(!parsed.success){setFormError(parsed.error.issues[0].message);return}saveForm(submitted)}}><div className={'modal-head'+(templates.open?' template-navigation-head':'')}>{templates.open&&<button type="button" className="template-back" aria-label={'Back to new '+(draft.type==='Overdub'?'overdub':'project')} onClick={templates.done}><ArrowLeft size={22}/></button>}<div className="eyebrow">{templates.open?'TEMPLATES':'SESSION DETAILS'}</div>{!draft.revision&&!templates.open&&<button type="button" className="project-templates-trigger" onClick={()=>{setFormError('');templates.begin()}}>Templates</button>}<button type="button" aria-label={templates.open?'Close templates':'Close form'} onClick={()=>templates.open?templates.done():setDraft(null)}><X/></button><h2 id="form-title">{templates.open?(draft.type==='Overdub'?'Overdub templates':'Project templates'):draft.type==='Overdub'?(draft.revision?'Edit overdub':'New overdub'):(draft.revision?'Edit project':'New project')}</h2>{draft.type==='Overdub'&&<p>Instrument tracks for a client’s song.</p>}</div><div className="form-body">{templates.open&&<div className="project-template-toolbar"><label>Saved templates<select disabled={templates.busy||!templates.loaded} value={templates.selection} onChange={e=>templates.choose(e.target.value)}><option value="">New template</option>{templates.items.map(item=><option key={item.name}>{item.name}</option>)}</select></label><button type="button" className="secondary" disabled={templates.busy||!templates.selection} onClick={()=>void templates.remove()}>Delete template</button></div>}<div className="fields"><ClientPicker disabled={false} required={!templates.open} key={draft.id} client={draft.client} clientId={draft.clientId} onChange={(client,clientId)=>setDraft({...draft,client,clientId})}/><label>{draft.type==='Overdub'?'Song name':'Project name'}<input required={!templates.open} maxLength={160} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})} placeholder={draft.type==='Overdub'?"Song to overdub":"The name on the record"}/></label></div><div className="fields three project-date-fields">{draft.type==='Overdub'?<InstrumentPicker disabled={false} key={draft.id} value={instrumentName(draft)} change={instrumentType=>setDraft({...draft,guitarType:undefined,instrumentType})}/>:<label>Release type<select value={draft.type} onChange={e=>{const type=e.target.value as Project['type'];if(type==='Single'&&draft.songs.length>1&&!confirm('Switching to a single removes every song except the first. Continue?'))return;setDraft({...draft,type,songs:type==='Single'?draft.songs.slice(0,1):draft.songs})}}><option>Single</option><option>EP</option><option>LP</option></select></label>}<div className="deadline-field"><label>Start date<input type="date" value={draft.startDate||''} onChange={e=>setDraft({...draft,startDate:e.target.value})}/></label></div><div className="deadline-field"><label>Deadline (optional)<input type="date" value={draft.deadline} onChange={e=>setDraft({...draft,deadline:e.target.value})}/></label>{draft.deadline&&<button type="button" className="remove-deadline" onClick={e=>{e.currentTarget.parentElement?.querySelector("input")?.focus({preventScroll:true});setDraft({...draft,deadline:""})}}><X size={15}/> Remove deadline</button>}</div><label>Priority (optional)<select value={draft.priorityEnabled?draft.priority:3} onChange={e=>setDraft({...draft,priorityEnabled:Number(e.target.value)!==3,priority:Number(e.target.value)})}>{['Lowest','Low','Unrated','High','Highest'].map((label,i)=><option key={label} value={i+1}>{i+1} — {label}</option>)}</select></label></div>{(draft.type==='LP'||draft.type==='EP')&&<><div className="section-title"><h3>Track list</h3><label className="count">Songs<input type="number" min={1} max={100} value={draft.songs.length} onChange={e=>{const n=Math.min(100,Math.max(1,Number(e.target.value)));setDraft({...draft,songs:Array.from({length:n},(_,i)=>draft.songs[i]||{id:uid(),name:'',completed:[]})})}}/></label></div><SortableStages stages={draft.songs} itemLabel="song" className="sortable-songs" onChange={songs=>setDraft({...draft,songs})}>{(s,i)=><label className="track-input" key={s.id}><span>{String(i+1).padStart(2,'0')}</span><input aria-label={`Song ${i+1} name`} required={!templates.open} placeholder="Song name" value={s.name} onChange={e=>setDraft({...draft,songs:draft.songs.map(x=>x.id===s.id?{...x,name:e.target.value}:x)})}/></label>}</SortableStages></>}<div className="section-title"><h3>Completion stages</h3><span className={Math.abs(draft.stages.reduce((v,t)=>v+t.weight,0)-100)<.001?'weight-ok':'late'}>{draft.stages.reduce((v,t)=>v+t.weight,0).toFixed(1).replace('.0','')} / 100%</span></div><p className="hint">Drag the handles to reorder stages, or focus a handle and use the arrow keys. The order applies to every song. Adjust weights in 5% steps; changes flow downward and the last stage holds the remainder.</p><SortableStages stages={draft.stages} onChange={stages=>setDraft({...draft,stages})}>{(t,stageIndex)=><div className="stage-editor" key={t.id}><div className="stage-input"><input required={!templates.open} aria-label={`Stage ${stageIndex+1} name`} placeholder={`Stage ${stageIndex+1} name`} value={t.name} onChange={e=>setDraft({...draft,stages:draft.stages.map(x=>x.id===t.id?{...x,name:e.target.value}:x)})}/><StageWeight disabled={false} name={t.name||('Stage '+(stageIndex+1))} value={t.weight} max={100-draft.stages.slice(0,stageIndex).reduce((v,x)=>v+x.weight,0)} remainder={stageIndex===draft.stages.length-1} onChange={value=>setDraft({...draft,stages:adjustStageWeight(draft.stages,stageIndex,value)})}/><StageDeadline canAdd={(t.substages?.length||0)<30} onAdd={()=>setDraft({...draft,stages:draft.stages.map(stage=>stage.id===t.id?{...stage,substages:[...(stage.substages||[]),{id:uid(),name:''}]}:stage)})} name={t.name||('Stage '+(stageIndex+1))} value={t.deadline} onChange={deadline=>setDraft({...draft,stages:draft.stages.map(x=>x.id===t.id?{...x,deadline}:x)})}/><button type="button" aria-label={`Remove ${t.name}`} disabled={draft.stages.length===1} onClick={()=>{if(draft.songs.some(s=>s.completed.includes(t.id))&&!confirm('Remove this stage and its completed progress?'))return;setDraft({...draft,stages:removeStage(draft.stages,stageIndex),songs:draft.songs.map(s=>({...s,completed:s.completed.filter(id=>id!==t.id&&!t.substages?.some(child=>child.id===id))}))})}}><X size={16}/></button></div>
 {(t.substages||[]).map(child=><div className="substage-editor" key={child.id}>
  <input required={!templates.open} maxLength={80} aria-label={'Substage name for '+t.name} placeholder="Substage name" value={child.name} onChange={e=>setDraft({...draft,stages:draft.stages.map(stage=>stage.id===t.id?{...stage,substages:stage.substages?.map(item=>item.id===child.id?{...item,name:e.target.value}:item)}:stage)})}/>
  <div className="substage-actions"><StageDeadline name={child.name||'Substage'} value={child.deadline} onChange={deadline=>setDraft(old=>old?{...old,stages:old.stages.map(stage=>stage.id===t.id?{...stage,substages:stage.substages?.map(item=>item.id===child.id?{...item,deadline}:item)}:stage)}:old)}/>
  <button type="button" aria-label={'Remove substage '+child.name} onClick={()=>setDraft({...draft,stages:draft.stages.map(stage=>stage.id===t.id?{...stage,substages:stage.substages?.filter(item=>item.id!==child.id)}:stage),songs:draft.songs.map(song=>({...song,completed:song.completed.filter(id=>id!==child.id)}))})}><X size={16}/></button></div>
 </div>)}</div>}</SortableStages><button type="button" className="add-stage" disabled={draft.stages.length>=30} onClick={()=>setDraft({...draft,stages:[...draft.stages,{id:uid(),name:'',weight:0}]})}><Plus size={15}/> Add stage</button>{formError&&<div className="error" role="alert">{formError}</div>}</div>{templates.open&&<div className="project-template-save">{!templates.selection||templates.naming?<><label>{templates.naming==='rename'?'New template name':'Template name'}<input maxLength={80} value={templates.name} onChange={e=>templates.setName(e.target.value)} placeholder="Name this template"/></label>{templates.naming==='rename'&&<button type="button" className="secondary" disabled={templates.busy||!templates.name.trim()} onClick={()=>void templates.rename()}>Confirm rename</button>}{templates.naming&&<button type="button" className="secondary" disabled={templates.busy} onClick={templates.cancelNaming}>Cancel</button>}</>:null}{templates.message&&<p role="status">{templates.message}</p>}</div>}<div className="modal-footer">{templates.open?<>{templates.selection&&<button type="button" className="secondary template-rename" disabled={templates.busy||templates.naming!==null} onClick={templates.beginRename}>Rename</button>}<button type="button" className="secondary" disabled={templates.busy||!templates.selection||templates.naming!==null} onClick={()=>void templates.save()}>Save</button><button type="button" className="secondary" disabled={templates.busy||((!templates.selection||templates.naming==='copy')&&!templates.name.trim())||templates.naming==='rename'} onClick={()=>templates.selection&&templates.naming!=='copy'?templates.beginCopy():void templates.save(true)}>{templates.busy?'Saving…':'Save as'}</button><button type="button" className="primary" onClick={()=>{setFormError('');templates.apply()}}>Use template</button></>:<>{draft.revision>0&&<button type="button" className="delete" onClick={()=>removeProject(draft)}><Trash2 size={16}/></button>}{draft.revision>0&&!draft.deliveredAt&&<button type="button" className="secondary hold-toggle" aria-pressed={!!draft.onHold} onClick={()=>setDraft({...draft,onHold:!draft.onHold})}>{draft.onHold?'Resume project':'Put on hold'}</button>}<button type="button" className="secondary" onClick={()=>setDraft(null)}>Cancel</button><button className="primary">{draft.revision?'Save changes':draft.type==='Overdub'?'Create overdub':'Create project'} <ChevronRight size={16}/></button></>}</div></form></section></div>}
</div>}
