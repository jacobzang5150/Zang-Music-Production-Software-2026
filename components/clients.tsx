'use client';
import {clientProjects,isSettled,type Project} from '@/lib/projects';
import {writes} from '@/lib/background';
import {useRef,useEffect,useState} from 'react';
import {ArrowLeft,ChevronRight,Plus,Search,Users,Trash2} from 'lucide-react';
import {ClientSchema,type Client} from '@/lib/clients';

export default function Clients({selected,onOpen,onBack,onDirtyChange,projects,projectsLoaded,projectError,onProject}:{
 projects:Project[];projectsLoaded:boolean;projectError:boolean;onProject:(id:string)=>void;
 selected:string|null;onOpen:(id:string)=>void;onBack:(removed?:boolean)=>void;onDirtyChange:(dirty:boolean)=>void;
}){
 const [clients,setClients]=useState<Client[]>([]),[loaded,setLoaded]=useState(false);
 const [draft,setDraft]=useState<Client|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [search,setSearch]=useState(''),[adding,setAdding]=useState(false),[name,setName]=useState('');
 const source=selected?.startsWith('from-project:')?projects.find(p=>p.id===selected.slice('from-project:'.length)):undefined;
 const current=source
  ?clients.find(client=>clientProjects([source],client,clients).length>0)
  :clients.find(client=>client.id===selected);
 async function load(){
  setError('');
  try{if(selected?.startsWith('from-project:'))await writes.wait('project:'+selected.slice('from-project:'.length));await writes.wait('client');const response=await fetch('/api/clients',{cache:'no-store'});if(!response.ok)throw Error('Could not load clients.');const rows=await response.json() as Client[];setClients(old=>[...rows.filter(r=>!old.some(c=>c.id===r.id)),...old])}
  catch(error){setError((error as Error).message)}finally{setLoaded(true)}
 }
 useEffect(()=>{void load()},[]);
 useEffect(()=>{setDraft(current?{...current}:null)},[current,selected]);
 useEffect(()=>{setNotice('');setError('')},[selected]);
 const dirty=!!draft&&JSON.stringify(draft)!==JSON.stringify(current);
 useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false)},[dirty,onDirtyChange]);
 async function save(value:Client){
  const parsed=ClientSchema.safeParse(value);
  if(!parsed.success){setError(parsed.error.issues[0].message);return}
  const next={...parsed.data,revision:value.revision};
  setError('');setNotice('');onDirtyChange(false);
  setClients(old=>[...old.filter(c=>c.id!==value.id),next]);
  setDraft(next);
  if(!current){setAdding(false);setName('');onOpen(value.id)}
  writes.enqueue('client',async()=>{
   const response=await fetch('/api/clients',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...next,revision:versions.current.get(value.id)??value.revision})});
   const saved=await response.json() as Client&{error?:string};
   if(!response.ok)throw Error(saved.error||'Could not save client.');
   versions.current.set(value.id,saved.revision);
  });
 }
 const versions=useRef(new Map<string,number>());
 function remove(){
  if(!current||!confirm('Delete '+current.name+' and their contact details?'))return;
  setClients(old=>old.filter(client=>client.id!==current.id));setDraft(null);onDirtyChange(false);onBack(true);
  writes.enqueue('client',async()=>{
   const response=await fetch('/api/clients',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:current.id,revision:versions.current.get(current.id)??current.revision})});
   if(!response.ok)throw Error((await response.json() as {error?:string}).error||'Could not delete client.');
  });
 }
 const related=current?clientProjects(projects,current,clients):[];
 const shown=clients.filter(client=>client.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  .sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id));
 const field=(key:'phone'|'email'|'company'|'website',label:string,type='text')=><label>{label}<input type={type} maxLength={key==='email'?254:key==='website'?2048:key==='phone'?80:160} value={draft?.[key]||''} onChange={event=>{setNotice('');setDraft({...draft!,[key]:event.target.value})}}/></label>;
 return <section className="clients-section" aria-label={selected?'Client profile':'Clients'}>
 {selected?<><button type="button" className="back" onClick={()=>onBack()}><ArrowLeft size={16}/> Back to Clients</button>
 <div className="title-row"><h1>{current?.name||'Client profile'}</h1></div>
 {!loaded||(selected.startsWith('from-project:')&&!projectsLoaded)?<div className="empty">Loading client…</div>:!current?<div className="empty">No matching client profile. Check the client in Edit Project.</div>:draft&&<form className="client-profile" onSubmit={event=>{event.preventDefault();void save(draft)}}>
 <div className="client-profile-grid">{field('phone','Phone number','tel')}{field('email','Email address','email')}{field('company','Company / organization')}{field('website','Website','url')}
 <label className="client-profile-wide">Address<textarea rows={3} maxLength={2000} value={draft.address||''} onChange={event=>setDraft({...draft,address:event.target.value})}/></label>
 <label className="client-profile-wide">Notes<textarea rows={6} maxLength={10000} value={draft.notes||''} onChange={event=>setDraft({...draft,notes:event.target.value})}/></label></div>
 <div className="client-profile-actions"><button className="primary" disabled={!dirty}>{'Save client profile'}</button><span role="status">{notice}</span><button type="button" className="client-delete secondary" aria-label="Delete client" title="Delete client" onClick={()=>void remove()}><Trash2 size={19}/></button></div></form>}
 {loaded&&current&&<section aria-labelledby="client-projects" style={{marginTop:28}}>
  <div className="section-title"><h3 id="client-projects">Projects</h3>{projectsLoaded&&!projectError&&<span>{related.length}</span>}</div>
  {!projectsLoaded?<p>Loading projects…</p>:!related.length?<p>{projectError?'Could not load projects.':'No projects yet.'}</p>:
   <div className="leads-list clients-list">{related.map(project=>
    <button key={project.id} type="button" className="lead-row" onClick={()=>onProject(project.id)}>
     <strong>{project.name}<small style={{display:'block',color:'var(--muted)',marginTop:4}}>{project.type}</small></strong>
     <small>{isSettled(project)?'Completed':project.deliveredAt?'Delivered':project.onHold?'On hold':'Ongoing'}</small>
     <ChevronRight size={18} aria-hidden="true"/>
    </button>
   )}</div>}
 </section>}</>:
 <><div className="title-row"><h1>Clients</h1><button type="button" className="primary" onClick={()=>{setAdding(true);setError('')}}><Plus size={18}/> New client</button></div>
 {adding&&<form className="lead-add" onSubmit={event=>{event.preventDefault();void save({id:crypto.randomUUID(),name,revision:0})}}><label>Client name<input autoFocus required maxLength={120} value={name} onChange={event=>setName(event.target.value)}/></label><button className="primary">{'Add client'}</button><button type="button" className="secondary" onClick={()=>{setAdding(false);setName('')}}>Cancel</button></form>}
 <div className="list-top"><span>{clients.length} {clients.length===1?'client':'clients'}</span><div className="search"><Search size={16}/><input aria-label="Search clients" placeholder="Search clients…" value={search} onChange={event=>setSearch(event.target.value)}/></div></div>
 {!loaded?<div className="empty">Loading clients…</div>:!shown.length?<div className="empty">{search?'No matching clients.':'Add a client to start your list.'}</div>:<div className="leads-list clients-list">{shown.map(client=><button type="button" className="lead-row" key={client.id} onClick={()=>onOpen(client.id)}><span className="lead-avatar"><Users size={17}/></span><strong>{client.name}</strong><ChevronRight size={18}/></button>)}</div>}</>}
 {error&&<div className="error" role="alert">{error} <button type="button" onClick={()=>void load()}>Reload clients</button></div>}
 </section>;
}
