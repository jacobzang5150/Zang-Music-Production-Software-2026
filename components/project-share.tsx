'use client';
import {recordUsage} from '@/lib/usage-browser';
import {useEffect,useRef,useState} from 'react';
import {Share2,X,Copy,ExternalLink,Check} from 'lucide-react';
import type {OwnerShare,ShareSettings} from '@/lib/project-share';
import {writes} from '@/lib/background';
import {copyShareAfterSave} from '@/lib/project-share-client';
import './project-share.css';

export default function ProjectShare({project}:{project:{id:string;name:string;client:string;clientId?:string}}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
 const [share,setShare]=useState<ShareSettings|null>(null),[showBudget,setShowBudget]=useState(false);
 const [error,setError]=useState(''),[copied,setCopied]=useState(false);
 const path='/api/project-share?id='+encodeURIComponent(project.id);
 const shareUrl=(token:string)=>new URL('/share/'+token+'?v=2',typeof window==='undefined'?'https://recordroomhq.com':window.location.origin).href;
 const url=share?shareUrl(share.token):'';
 const changed=!!share&&(share.showBudget!==showBudget);
 function accept(result:OwnerShare){
  setShare(result.share);
  setShowBudget(result.share?.showBudget??false);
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
 async function persist(revoke=false){
  await writes.wait('project:'+project.id);
  const response=await fetch(path,{method:revoke?'DELETE':'PUT',headers:{'Content-Type':'application/json'},
   body:revoke?undefined:JSON.stringify({id:project.id,showBudget})});
  const data=await response.json() as OwnerShare&{error?:string};
  if(!response.ok)throw Error(data.error||'Could not update sharing.');
  if(revoke){setShare(null);setShowBudget(false)}else{
   if(!data.share||data.share.showBudget!==showBudget)throw Error('Could not confirm sharing settings. Please try again.');
   accept(data);
  }
  return data;
 }
 async function update(revoke=false){
  if(busy)return;
  setBusy(true);setError('');setCopied(false);
  try{await persist(revoke)}
  catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function copy(){
  if(busy||!share)return;
  setBusy(true);setError('');setCopied(false);
  try{
   if(changed){
    const success=await copyShareAfterSave(async()=>{
     const data=await persist();
     return shareUrl(data.share!.token);
    },navigator.clipboard,typeof ClipboardItem==='undefined'?undefined:ClipboardItem);
    if(!success){setError('Sharing settings saved. Select and copy the link from the box below.');return}
   }else{
    try{await navigator.clipboard.writeText(url)}
    catch{setError('Select and copy the link from the box below.');return}
   }
   setCopied(true);
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <>
  <button type="button" className="project-edit-icon project-share-button" title="Share project" aria-label="Share project" onClick={()=>{recordUsage('sharing');setError('');setReady(false);setOpen(true)}}><Share2 size={20}/></button>
  {open&&<dialog ref={dialog} className="project-share-dialog" aria-labelledby="project-share-heading" onCancel={e=>{e.preventDefault();close()}}>
   <header><div><h2 id="project-share-heading">Share project</h2><p>{project.client} · {project.name}</p></div><button type="button" className="share-close" aria-label="Close sharing" onClick={close}><X size={21}/></button></header>
   {error&&<div role="alert" className="error">{error}</div>}
   {!ready?<p>{error?'Close and reopen sharing to retry.':'Loading sharing…'}</p>:<>
    <p className="share-description">Anyone with this link can view live completion stages and the Google Drive link. By selecting their name, clients can view their ongoing and past projects. Drive permissions still apply.{!project.clientId&&' Link this project to a saved client profile to display their other projects.'}</p>
    <label className="share-option"><input type="checkbox" checked={showBudget} disabled={busy} onChange={e=>{setShowBudget(e.target.checked);setCopied(false)}}/><span><strong>Show budget for this project</strong><small>Includes rates, quantities and totals. A linked budget is shown only when all its projects belong to this client. Private session notes are excluded.</small></span></label>
    {share&&<div className="share-link"><label htmlFor="client-share-url">Client link</label><div><input id="client-share-url" readOnly value={url} onFocus={e=>e.currentTarget.select()}/><button type="button" className="primary" disabled={busy} onClick={()=>void copy()}>{copied?<Check size={17}/>:<Copy size={17}/>} {busy?(changed?'Saving…':'Working…'):copied?'Copied':'Copy'}</button></div><a href={url} target="_blank" rel="noopener noreferrer">Open artist view <ExternalLink size={14}/></a></div>}
    <footer>{share&&<button type="button" className="secondary share-revoke" disabled={busy} onClick={()=>{if(confirm('Disable this client link? Anyone using it will lose access.'))void update(true)}}>Revoke link</button>}
    <button type="button" className="primary" disabled={busy||!!share&&!changed} onClick={()=>void update()}>{share?'Save changes':'Create link'}</button></footer>
   </>}
  </dialog>}
 </>;
}
