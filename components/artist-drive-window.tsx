'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,ArrowRight,ChevronRight,Download,FileText,Folder,FolderOpen,Music2,RefreshCw,X} from 'lucide-react';
import {ARTIST_AUDIO_LIMIT,ARTIST_TEXT_LIMIT,ArtistDriveApi,artistDrivePreview,artistDriveShortcut} from '@/lib/artist-drive';
import {DRIVE_FOLDER,DriveError,isAudio,isText,readableSize,type DriveFile} from '@/lib/drive-files';
import {connectArtistDrive,prepareArtistDriveIdentity} from '@/lib/google-drive-browser';

type Media={file:DriveFile;url?:string;text?:string};
type Props={url:string;apiKey:string;clientId:string;onClose:()=>void};
const googleFile=(file:DriveFile)=>file.mimeType.startsWith('application/vnd.google-apps.');
const message=(e:unknown)=>e instanceof Error?e.message:'Google Drive could not load this item.';
const needsAccess=(e:unknown)=>e instanceof DriveError&&[401,403,404,503].includes(e.status);
const byteLimit=(file:DriveFile)=>isText(file)?ARTIST_TEXT_LIMIT:ARTIST_AUDIO_LIMIT;

function ArtistDriveWindow({url,apiKey,clientId,onClose}:Props){
 const dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const [artistToken,setArtistToken]=useState<string>();
 const [identityReady,setIdentityReady]=useState(false),[connecting,setConnecting]=useState(false),[identityError,setIdentityError]=useState(false);
 const [error,setError]=useState(''),[accessNeeded,setAccessNeeded]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState('');
 const [files,setFiles]=useState<DriveFile[]>([]),[trail,setTrail]=useState<DriveFile[]>([]),[page,setPage]=useState<string>();
 const [query,setQuery]=useState(''),[media,setMedia]=useState<Media|null>(null),[mediaLoading,setMediaLoading]=useState(false),[downloading,setDownloading]=useState(false);
 const [history,setHistory]=useState<{paths:DriveFile[][];index:number}>({paths:[],index:0});
 const [reload,setReload]=useState(0);
 const api=useRef<ArtistDriveApi|null>(null),read=useRef<AbortController|null>(null),preview=useRef<AbortController|null>(null),download=useRef<AbortController|null>(null);
 const objectUrl=useRef<string|null>(null),alive=useRef(false);
 const root=trail[0],folder=trail.at(-1);
 function clearMedia(){
  preview.current?.abort();preview.current=null;download.current?.abort();download.current=null;
  if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null}
  setMedia(null);setMediaLoading(false);setDownloading(false);setNotice('');
 }
 useEffect(()=>{
  const d=dialog.current;alive.current=true;const old=document.body.style.overflow;document.body.style.overflow='hidden';
  if(d&&!d.open)d.showModal();closeButton.current?.focus();
  return()=>{alive.current=false;read.current?.abort();preview.current?.abort();download.current?.abort();if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);document.body.style.overflow=old;if(d?.open)d.close()};
 },[]);
 // Load Google's identity script only if the artist needs their own Google permissions.
 useEffect(()=>{
  if(!accessNeeded||!clientId||identityReady)return;
  let active=true;prepareArtistDriveIdentity().then(()=>{if(active)setIdentityReady(true)}).catch(()=>{if(active)setIdentityError(true)});
  return()=>{active=false};
 },[accessNeeded,clientId,identityReady]);
 function fail(e:unknown){if(!alive.current)return;setError(message(e));setAccessNeeded(needsAccess(e))}
 useEffect(()=>{
  let active=true;const controller=new AbortController();read.current?.abort();read.current=controller;
  clearMedia();setError('');setAccessNeeded(false);setLoading(true);setFiles([]);setTrail([]);setPage(undefined);setHistory({paths:[],index:0});
  void(async()=>{
   try{
    const client=new ArtistDriveApi(url,apiKey,artistToken);api.current=client;
    const file=await client.root(controller.signal);if(!active||controller.signal.aborted)return;
    if(file.mimeType===DRIVE_FOLDER){
     const result=await client.list(file.id,undefined,controller.signal);if(!active||controller.signal.aborted)return;
     setTrail([file]);setFiles(result.files);setPage(result.nextPageToken);setHistory({paths:[[file]],index:0});
    }else{setFiles([file]);setTrail([])}
   }catch(e){if(active&&!controller.signal.aborted)fail(e)}
   finally{if(active&&!controller.signal.aborted)setLoading(false)}
  })();
  return()=>{active=false;controller.abort()};
 },[url,apiKey,artistToken,reload]);
 async function list(path:DriveFile[],more?:string,record=true){
  const target=path.at(-1);if(!target||!api.current)return;
  read.current?.abort();const controller=new AbortController();read.current=controller;
  setError('');setAccessNeeded(false);setLoading(true);
  if(!more){clearMedia();setTrail(path);setFiles([]);setPage(undefined);setQuery('');
   if(record)setHistory(old=>old.paths[old.index]?.at(-1)?.id===target.id?old:{paths:[...old.paths.slice(0,old.index+1),path],index:old.index+1});
  }
  try{const result=await api.current.list(target.id,more,controller.signal);if(controller.signal.aborted||!alive.current)return;
   setFiles(old=>more?[...new Map([...old,...result.files].map(f=>[f.id,f])).values()]:result.files);setPage(result.nextPageToken);
  }catch(e){if(!controller.signal.aborted)fail(e)}
  finally{if(!controller.signal.aborted&&alive.current)setLoading(false)}
 }
 function go(direction:number){
  if(media&&direction===-1){clearMedia();return}
  const index=history.index+direction,path=history.paths[index];if(!path)return;
  setHistory(old=>({...old,index}));void list(path,undefined,false);
 }
 async function connect(){
  if(!identityReady||!clientId||connecting)return;
  setConnecting(true);setError('');
  try{const token=await connectArtistDrive(clientId);if(alive.current){setArtistToken(token);setReload(n=>n+1)}}catch(e){if(alive.current)setError(message(e))}
  finally{if(alive.current)setConnecting(false)}
 }
 async function open(file:DriveFile){
  if(loading||artistDriveShortcut(file))return;
  if(file.mimeType===DRIVE_FOLDER){void list([...trail,file]);return}
  clearMedia();setError('');setAccessNeeded(false);setMedia({file});
  if(file.capabilities?.canDownload===false||!(isAudio(file)||isText(file))||googleFile(file)||Number(file.size)>byteLimit(file))return;
  const controller=new AbortController();preview.current=controller;setMediaLoading(true);
  try{
   const blob=await api.current!.content(file.id,controller.signal);if(controller.signal.aborted||!alive.current)return;
   if(isText(file)){const text=await blob.text();if(!controller.signal.aborted&&alive.current)setMedia({file,text})}
   else{objectUrl.current=URL.createObjectURL(blob);setMedia({file,url:objectUrl.current})}
  }catch(e){if(!controller.signal.aborted){fail(e);setNotice('Try the Google file preview below.')}}finally{if(!controller.signal.aborted&&alive.current)setMediaLoading(false)}
 }
 async function save(file:DriveFile){
  if(downloading||file.capabilities?.canDownload===false||googleFile(file))return;
  if(media?.url&&media.file.id===file.id){const a=document.createElement('a');a.href=media.url;a.download=file.name;a.click();return}
  const controller=new AbortController();download.current=controller;setDownloading(true);setError('');
  try{const blob=await api.current!.content(file.id,controller.signal);if(controller.signal.aborted||!alive.current)return;
   const link=URL.createObjectURL(blob),a=document.createElement('a');a.href=link;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(link),60000);
  }catch(e){if(!controller.signal.aborted)fail(e)}finally{if(!controller.signal.aborted&&alive.current)setDownloading(false)}
 }
 const shown=files.filter(file=>file.name.toLowerCase().includes(query.toLowerCase()));
 const retry=()=>setReload(n=>n+1);
 const refresh=()=>folder?void list(trail,undefined,false):retry();
 return createPortal(<dialog className="drive-window artist-drive-dialog" ref={dialog} aria-labelledby="artist-drive-title" onCancel={e=>{e.preventDefault();onClose()}}>
  <div className="drive-window-head"><div><div className="eyebrow">SESSION FILES</div><h2 id="artist-drive-title">Google Drive</h2></div><div className="drive-window-head-actions"><button ref={closeButton} type="button" className="drive-icon-action" aria-label="Close Google Drive" onClick={onClose}><X size={22}/></button></div></div>
  <div className="drive-toolbar"><div className="drive-history-buttons"><button className="drive-icon-action" type="button" aria-label="Back in Google Drive" disabled={(!media&&history.index===0)||loading} onClick={()=>go(-1)}><ArrowLeft size={18}/></button><button className="drive-icon-action" type="button" aria-label="Forward in Google Drive" disabled={history.index>=history.paths.length-1||loading} onClick={()=>go(1)}><ArrowRight size={18}/></button></div>
   <div className="drive-breadcrumbs">{media?<button type="button" onClick={clearMedia}><ArrowLeft size={16}/> Files</button>:trail.length?trail.map((part,index)=><span key={part.id}>{index>0&&<ChevronRight size={13}/>}<button type="button" disabled={loading} aria-current={index===trail.length-1?'location':undefined} onClick={()=>void list(trail.slice(0,index+1))}>{part.name}</button></span>):<span>Project files</span>}</div>
   <div className="drive-tool-actions"><button className="secondary" type="button" disabled={loading} aria-label="Refresh folder" onClick={refresh}><RefreshCw size={16}/></button></div>
  </div>
  {error&&<div className="drive-error" role="alert">{error}</div>}{notice&&<p className="drive-notice" role="status">{notice}</p>}
  {accessNeeded&&<div className="artist-drive-access">
   <p>Private folders require your own Google Drive access. Sign in to Google or ask your producer to enable link sharing.</p>
   {clientId&&<button className="secondary" type="button" disabled={!identityReady||connecting} onClick={connect}>{connecting?'Connecting…':identityReady?'Sign in to Google':identityError?'Google sign-in unavailable':'Loading Google…'}</button>}
   <button className="secondary" type="button" disabled={loading} onClick={()=>{if(identityError){setIdentityError(false);void prepareArtistDriveIdentity().then(()=>setIdentityReady(true)).catch(()=>setIdentityError(true))}retry()}}>Retry</button>
  </div>}
  {media?<div className="drive-file-preview"><div className="drive-file-heading"><div><h3>{media.file.name}</h3><span>{readableSize(media.file.size)}</span></div>
   {!googleFile(media.file)&&media.file.capabilities?.canDownload!==false&&<div><button className="secondary" type="button" disabled={downloading||mediaLoading||Number(media.file.size)>ARTIST_AUDIO_LIMIT} onClick={()=>void save(media.file)}><Download size={15}/> {downloading?'Downloading…':'Download'}</button></div>}</div>
   {mediaLoading?<div className="drive-empty">Loading file…</div>:media.url?<div className="drive-audio"><Music2 size={56}/><audio key={media.url} controls preload="metadata" src={media.url} onError={()=>setNotice('Your browser cannot play this audio format. Download the file to listen to it.')} aria-label={'Play '+media.file.name}/></div>:media.text!==undefined?<div className="drive-text-editor"><textarea aria-label={'View '+media.file.name} readOnly value={media.text}/></div>:<><iframe title={'Preview '+media.file.name} src={artistDrivePreview(media.file)} sandbox="allow-scripts allow-same-origin allow-presentation allow-downloads" allow="autoplay; fullscreen" referrerPolicy="no-referrer"/><p className="drive-preview-hint">{Number(media.file.size)>ARTIST_AUDIO_LIMIT?'For large files, use the download control in the Google preview if available.':'Google Drive controls file preview and download permissions.'}</p></>}
  </div>:<div className="drive-file-browser"><input className="drive-search" type="search" aria-label="Filter files in this folder" placeholder="Filter this folder…" value={query} onChange={e=>setQuery(e.target.value)}/><div className="drive-file-list" aria-busy={loading}>
   {loading&&!files.length?<div className="drive-empty">Loading your files…</div>:!shown.length?<div className="drive-empty"><FolderOpen size={38}/><p>{error?'No files available.':query?'No matching files.':'This folder is empty.'}</p></div>:shown.map(file=><div className="drive-file-row" key={file.id}>
    <button className="drive-file-open" type="button" disabled={loading||artistDriveShortcut(file)} onClick={()=>void open(file)}>{file.mimeType===DRIVE_FOLDER?<Folder size={22}/>:isAudio(file)?<Music2 size={22}/>:<FileText size={22}/>}<span><strong>{file.name}</strong><small>{artistDriveShortcut(file)?'Shortcut · ask for the original file':file.mimeType===DRIVE_FOLDER?'Folder':readableSize(file.size)||'Google file'}</small></span></button><span className="drive-file-date">{file.modifiedTime?new Date(file.modifiedTime).toLocaleDateString():''}</span>{file.mimeType===DRIVE_FOLDER&&<ChevronRight size={16}/>}
   </div>)}</div>{page&&folder&&<button className="secondary drive-load-more" type="button" disabled={loading} onClick={()=>void list(trail,page)}>Load more files</button>}</div>}
  <div className="drive-window-footer artist-drive-footer"><span>Read-only · {root?.name||'Project files'}</span></div>
 </dialog>,document.body);
}
export default function ArtistDrive({url,apiKey,clientId}:{url:string;apiKey:string;clientId:string}){
 const [open,setOpen]=useState(false);
 return <><button type="button" className="client-drive" onClick={()=>setOpen(true)}><FolderOpen size={19}/> Google Drive</button>{open&&<ArtistDriveWindow url={url} apiKey={apiKey} clientId={clientId} onClose={()=>setOpen(false)}/>}</>
}
