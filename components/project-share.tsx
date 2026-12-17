'use client';
import {useEffect,useRef,useState} from 'react';
import {Share2,X,Copy,ExternalLink,Check} from 'lucide-react';
import type {OwnerShare,ShareSettings} from '@/lib/project-share';
import {writes} from '@/lib/background';
import './project-share.css';

export default function ProjectShare({project}:{project:{id:string;name:string;client:string;clientId?:string}}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
 const [share,setShare]=useState<ShareSettings|null>(null),[includeOther,setIncludeOther]=useState(!!project.clientId),[showBudget,setShowBudget]=useState(false),[includePast,setIncludePast]=useState(true),[canInclude,setCanInclude]=useState(!!project.clientId);
 const [error,setError]=useState(''),[copied,setCopied]=useState(false);
 const path='/api/project-share?id='+encodeURIComponent(project.id);
 const url=share?new URL('/share/'+share.token+'?v=2',typeof window==='undefined'?'https://recordroomhq.com':window.location.origin).href:'';
 const changed=!!share&&(share.includeOther!==includeOther||share.showBudget!==showBudget||share.includePast!==(includeOther&&includePast));
 function accept(result:OwnerShare){
  setShare(result.share);setCanInclude(!!result.canIncludeOthers);
  setIncludeOther(result.share?.includeOther??!!result.canIncludeOthers);
  setShowBudget(result.share?.showBudget??false);
  setIncludePast(result.share?.includePast??true);
 }
 useEffect(()=>{
  if(!open)return;
  const node=dialog.current;node?.showModal();let live=true;
  void(async()=>{
   try{
    await writes.wait('project:'+project.id);
    const response=await fetch(path,{cache:'no-store'}),data=await response.json() as OwnerShare&{error?:string};
    if(!response.ok)throw Error(data.error||'Could not load sharing.');
    if(live){accept(data);setReady(true)}
   }catch(e){if(live)setError((e as Error).message)}
  })();
  return()=>{live=false;if(node?.open)node.close()};
 },[open,path,project.id]);
 function close(){setOpen(false);setCopied(false)}
 async function update(revoke=false){
  if(busy)return;
  setBusy(true);setError('');setCopied(false);
  try{
   await writes.wait('project:'+project.id);
   const response=await fetch(path,{method:revoke?'DELETE':'PUT',headers:{'Content-Type':'application/json'},
    body:revoke?undefined:JSON.stringify({id:project.id,includeOther,showBudget,includePast:includeOther&&includePast})});
   const data=await response.json() as OwnerShare&{error?:string};
   if(!response.ok)throw Error(data.error||'Could not update sharing.');
   if(revoke){setShare(null);setShowBudget(false);setIncludePast(true)}else accept(data);
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function copy(){
  try{await navigator.clipboard.writeText(url);setCopied(true)}
  catch{setError('Select and copy the link from the box below.')}
 }
 return <>
  <button type="button" className="project-edit-icon project-share-button" title="Share project" aria-label="Share project" onClick={()=>{setError('');setReady(false);setOpen(true)}}><Share2 size={20}/></button>
  {open&&<dialog ref={dialog} className="project-share-dialog" aria-labelledby="project-share-heading" onCancel={e=>{e.preventDefault();close()}}>
   <header><div><h2 id="project-share-heading">Share project</h2><p>{project.client} · {project.name}</p></div><button type="button" className="share-close" aria-label="Close sharing" onClick={close}><X size={21}/></button></header>
   {error&&<div role="alert" className="error">{error}</div>}
   {!ready?<p>{error?'Close and reopen sharing to retry.':'Loading sharing…'}</p>:<>
    <p className="share-description">Anyone with this link can view live completion stages and the Google Drive link. Drive permissions still apply.</p>
    <label className="share-option"><input type="checkbox" checked={includeOther} disabled={!canInclude||busy} onChange={e=>{setIncludeOther(e.target.checked);setCopied(false)}}/><span><strong>Include other ongoing projects for {project.client}</strong><small>{canInclude?'The client can see their ongoing projects, including future ones, by selecting their name.':'A saved client profile is required to include other projects.'}</small></span></label>
    {includeOther&&<label className="share-option"><input type="checkbox" checked={includePast} disabled={!canInclude||busy} onChange={e=>{setIncludePast(e.target.checked);setCopied(false)}}/><span><strong>Include past projects</strong><small>Show this client's delivered projects alongside their ongoing projects.</small></span></label>}
    <label className="share-option"><input type="checkbox" checked={showBudget} disabled={busy} onChange={e=>{setShowBudget(e.target.checked);setCopied(false)}}/><span><strong>Show budget for this project</strong><small>Includes rates, quantities and totals. A linked budget is shown only when all its projects belong to this client. Private session notes are excluded.</small></span></label>
    {share&&<div className="share-link"><label htmlFor="client-share-url">Client link</label><div><input id="client-share-url" readOnly value={url} onFocus={e=>e.currentTarget.select()}/><button type="button" className="primary" disabled={changed||busy} onClick={()=>void copy()}>{copied?<Check size={17}/>:<Copy size={17}/>} {copied?'Copied':'Copy'}</button></div><a href={url} target="_blank" rel="noopener noreferrer">Open client view <ExternalLink size={14}/></a></div>}
    <footer>{share&&<button type="button" className="secondary share-revoke" disabled={busy} onClick={()=>{if(confirm('Disable this client link? Anyone using it will lose access.'))void update(true)}}>Revoke link</button>}
    <button type="button" className="primary" disabled={busy||!!share&&!changed} onClick={()=>void update()}>{share?'Save changes':'Create link'}</button></footer>
   </>}
  </dialog>}
 </>;
}
