'use client';
import {recordUsage} from '@/lib/usage-browser';
import {writes} from '@/lib/background';
import DriveStorage from './drive-storage';
import {useStudio} from './record-room';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X,Folder,Music2,FileText,Upload,RefreshCw,ChevronRight,ArrowLeft,ArrowRight,Pencil,Download,ExternalLink,LogOut,FolderOpen,Trash2,FolderPlus,Copy} from 'lucide-react';
import {DriveApi,DriveError,DRIVE_FOLDER,parseDriveLink,driveFileUrl,isAudio,isText,readableSize,type DriveFile} from '@/lib/drive-files';
import {prepareDrive,connectDrive,currentDriveToken,forgetDriveToken,disconnectDrive,restoreDriveConnection,pickDriveFolder,type DriveConfig} from '@/lib/google-drive-browser';

import {connectDriveHistory} from '@/lib/drive-history';
import {backgroundDriveUploads,observeDriveUploads,addDriveUploads} from '@/lib/drive-upload-queue';
import {folderDropJobs} from '@/lib/drive-folder-drop';
import {uploadBatchPercent} from '@/lib/drive-upload-progress';

import {listClientFolders} from '@/lib/drive-folders';
const directoryRoot:DriveFile={id:':clients',name:'Client folders',mimeType:DRIVE_FOLDER};
type Media={file:DriveFile;url?:string;text?:string};
export default function DriveWindow({url,onClose,onLinkChange,managed=false,clientDirectory=false,syncRunning,syncError,onRetry}:{url:string;onClose:()=>void;onLinkChange:(url:string)=>Promise<boolean>;managed?:boolean;clientDirectory?:boolean;syncRunning?:boolean;syncError?:string;onRetry?:()=>void}){
 const {settings}=useStudio();
 const [config,setConfig]=useState<DriveConfig|null>(null),[configLoading,setConfigLoading]=useState(true);
 useEffect(()=>{recordUsage('drive')},[]);
 const [token,setToken]=useState<string|null>(()=>currentDriveToken()),[connecting,setConnecting]=useState(false),[restoring,setRestoring]=useState(!currentDriveToken());
 const [files,setFiles]=useState<DriveFile[]>([]),[trail,setTrail]=useState<DriveFile[]>([]),[nextPage,setNextPage]=useState<string>();
 const [missingFolder,setMissingFolder]=useState(false);
 const [loading,setLoading]=useState(false),[mediaLoading,setMediaLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[query,setQuery]=useState('');
 const [operation,setOperation]=useState(''),[percent,setPercent]=useState(0),[dragging,setDragging]=useState(false),[picking,setPicking]=useState(false);
 const [uploadBatch,setUploadBatch]=useState<{total:number;completed:number;replacing:boolean}|null>(null);
 const [dropFolder,setDropFolder]=useState<string|null>(null),[dragFile,setDragFile]=useState<string|null>(null);
 const draggedFile=useRef<DriveFile|null>(null),dragImage=useRef<HTMLElement|null>(null);
 const [media,setMedia]=useState<Media|null>(null),[textDraft,setTextDraft]=useState(''),[rename,setRename]=useState<DriveFile|null>(null),[name,setName]=useState('');
 const api=useRef<DriveApi|null>(null),panel=useRef<HTMLDivElement>(null),closeButton=useRef<HTMLButtonElement>(null),uploadInput=useRef<HTMLInputElement>(null),replaceInput=useRef<HTMLInputElement>(null);
 const [creatingFolder,setCreatingFolder]=useState(false),[folderName,setFolderName]=useState('');const newFolderId=useRef<string|null>(null);
 const [replacement,setReplacement]=useState<{target:DriveFile;file:File}|null>(null);
 const operationRef=useRef(false),pickerRef=useRef(false),alive=useRef(true),request=useRef(0),dragDepth=useRef(0);
 const readController=useRef<AbortController|null>(null),writeController=useRef<AbortController|null>(null),mediaController=useRef<AbortController|null>(null),objectUrl=useRef<string|null>(null);
 const folder=trail.at(-1);
 const driveHistory=useRef<ReturnType<typeof connectDriveHistory>|null>(null);
 const [canBack,setCanBack]=useState(false),[canForward,setCanForward]=useState(false);
 const uploadQueue=useRef(backgroundDriveUploads());
 const uploadAccepting=!!token&&(!operation||!!uploadBatch&&!uploadBatch.replacing)&&!picking;
 const navRef=useRef<(path:DriveFile[])=>void>(()=>{});navRef.current=path=>{void listFolder(path.at(-1)!,path,undefined,true)};
 const navigationBusy=(!!operation&&(!uploadBatch||uploadBatch.replacing))||picking;
 const busy=!!operation||loading||mediaLoading||picking;
 const view=useRef({folder,trail,media});view.current={folder,trail,media};
 const closeRef=useRef(onClose);closeRef.current=onClose;
 const mediaDirty=media?.text!==undefined&&textDraft!==media.text;
 const dirtyRef=useRef(false);dirtyRef.current=mediaDirty;
 function clearMedia(){mediaController.current?.abort();mediaController.current=null;setMediaLoading(false);if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null}setMedia(null);setTextDraft('');setReplacement(null)}
 function close(){if(dirtyRef.current&&!confirm('Discard unsaved file edits?'))return;closeRef.current()}
 useEffect(()=>{
  alive.current=true;window.dispatchEvent(new Event('session-drive-files-changed'));const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';closeButton.current?.focus();
  const key=(e:KeyboardEvent)=>{
   if(pickerRef.current)return;
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close()}
   if(e.key==='Tab'){
    const focusRoot=panel.current?.querySelector<HTMLElement>('.drive-rename-overlay')||panel.current;
    const elements=Array.from(focusRoot?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),audio,[tabindex="0"]')||[]).filter(el=>el.getClientRects().length);
    const first=elements[0],last=elements.at(-1);
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
   }
  };
  const leaving=(e:BeforeUnloadEvent)=>{if(operationRef.current||dirtyRef.current){e.preventDefault();e.returnValue=''}};
  document.addEventListener('keydown',key,true);window.addEventListener('beforeunload',leaving);
  return()=>{alive.current=false;request.current++;readController.current?.abort();writeController.current?.abort();mediaController.current?.abort();if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);document.body.style.overflow=overflow;document.removeEventListener('keydown',key,true);window.removeEventListener('beforeunload',leaving);previous?.focus()};
 },[]);
 useEffect(()=>{
  const renamed=(event:Event)=>{
   const change=(event as CustomEvent<{id:string;name:string;parent?:DriveFile}>).detail;if(!change)return;
   const update=(file:DriveFile)=>file.id===change.id?{...file,name:change.name}:file;
   setFiles(files=>files.map(update));setTrail(path=>{const updated=path.map(update);const index=updated.findIndex(file=>file.id===change.id);return !clientDirectory&&change.parent&&index>=0?[change.parent,...updated.slice(index)]:updated});setMedia(value=>value?{...value,file:update(value.file)}:value);
  };
  window.addEventListener('session-drive-name-synced',renamed);
  return()=>window.removeEventListener('session-drive-name-synced',renamed);
 },[]);
 useEffect(()=>{
  const history=connectDriveHistory(window,path=>navRef.current(path),()=>closeRef.current(),()=>!dirtyRef.current||confirm('Discard unsaved file edits?'),(back,forward)=>{setCanBack(back);setCanForward(forward)});
  driveHistory.current=history;
  const mouse=(e:MouseEvent)=>{if(e.button!==3&&e.button!==4)return;e.preventDefault();e.stopImmediatePropagation();if(e.type==='mousedown'){if(e.button===3)history.back();else history.forward()}};
  window.addEventListener('mousedown',mouse,true);window.addEventListener('mouseup',mouse,true);window.addEventListener('auxclick',mouse,true);
  return()=>{history.dispose();driveHistory.current=null;window.removeEventListener('mousedown',mouse,true);window.removeEventListener('mouseup',mouse,true);window.removeEventListener('auxclick',mouse,true)};
 },[]);
 useEffect(()=>observeDriveUploads({changed:state=>{
    if(!alive.current)return;
    operationRef.current=state.active;
    setOperation(state.active?'Uploading '+state.name:'');setPercent(state.percent);
    setUploadBatch(state.active?{total:state.total,completed:state.completed,replacing:false}:null);
    if(!state.active&&state.total>0)setNotice(`${state.completed-state.failed} items uploaded${state.failed?`; ${state.failed} failed`:''}.`);
   },failed:failure,finished:job=>{
    if(!alive.current)return;const current=view.current;
    if(current.folder?.id===job.destination.id&&!current.media)void listFolder(current.folder,current.trail);
   }}),[]);
 async function setup(){setConfigLoading(true);setError('');try{const c=await prepareDrive();if(alive.current)setConfig(c)}catch(e){if(alive.current)setError((e as Error).message)}finally{if(alive.current)setConfigLoading(false)}}
 useEffect(()=>{void setup();const auth=()=>setToken(currentDriveToken());window.addEventListener('session-drive-auth',auth);void restoreDriveConnection().finally(()=>setRestoring(false));return()=>window.removeEventListener('session-drive-auth',auth)},[]);
 function failure(e:unknown){if(!alive.current||(e as Error).name==='AbortError')return;if(e instanceof DriveError&&e.status===401){forgetDriveToken();setToken(null);void restoreDriveConnection()}setError((e as Error).message||'Something went wrong. Please retry.')}
 async function listFolder(target:DriveFile,path:DriveFile[],more?:string,fromHistory=false){
  if(!api.current)return;readController.current?.abort();const controller=new AbortController();readController.current=controller;const seq=++request.current;
  if(!more&&!fromHistory)driveHistory.current?.record(path);
  setLoading(true);setError('');if(!more){clearMedia();setFiles([]);setTrail(path);setNextPage(undefined);setQuery('')}
  try{const result=target.id===directoryRoot.id?{files:await listClientFolders(api.current,controller.signal),nextPageToken:undefined}:await api.current.list(target.id,more,controller.signal);if(seq!==request.current||!alive.current)return;setFiles(prev=>more?[...prev,...result.files]:result.files);setNextPage(result.nextPageToken)}catch(e){if(seq===request.current&&!controller.signal.aborted)failure(e)}finally{if(seq===request.current&&alive.current)setLoading(false)}
 }
 useEffect(()=>{
  if(!token){readController.current?.abort();request.current++;setLoading(false);clearMedia();return}
  setMissingFolder(false);const client=new DriveApi(token);api.current=client;const parsed=parseDriveLink(url);const controller=new AbortController();readController.current?.abort();readController.current=controller;const seq=++request.current;
  setError('');setLoading(false);setFiles([]);setTrail([]);setNextPage(undefined);clearMedia();
  if(clientDirectory){setNotice('');void listFolder(directoryRoot,[directoryRoot]);return()=>readController.current?.abort()}
  if(!parsed){setNotice(managed?'':'Choose a Google Drive folder to use in this project.');return}
  if(parsed.resourceKey)client.keys.set(parsed.id,parsed.resourceKey);
  setLoading(true);
  void(async()=>{try{
   let root=await client.get(parsed.id,controller.signal);
   if(root.shortcutDetails)root=await client.get(root.shortcutDetails.targetId,controller.signal);
   if(seq!==request.current||!alive.current)return;
   if(root.trashed){setMissingFolder(true);setNotice('');return}
   if(root.mimeType===DRIVE_FOLDER){
    setTrail([root]);
    // Start in the saved project folder; its real parent is navigation only.
    // A missing/inaccessible parent must not block access to the project itself.
    const [result,parent]=await Promise.all([
     client.list(root.id,undefined,controller.signal),
     root.parents?.[0]?client.get(root.parents[0],controller.signal).catch(()=>null):Promise.resolve(null)
    ]);
    if(seq!==request.current||!alive.current)return;
    const initialPath=parent&&parent.mimeType===DRIVE_FOLDER&&!parent.trashed&&parent.id!==root.id?[parent,root]:[root];setTrail(initialPath);driveHistory.current?.record(initialPath);
    setFiles(result.files);setNextPage(result.nextPageToken)
   }else setFiles([root]);
   setNotice('');
  }catch(e){if(seq===request.current&&!controller.signal.aborted){
   if(e instanceof DriveError&&e.status===404){setMissingFolder(true);setNotice('');setTrail([])}
   else failure(e)
  }}finally{if(seq===request.current&&alive.current)setLoading(false)}})();
  return()=>controller.abort();
 },[token,url,clientDirectory]);
 async function connect(){if(!config||connecting)return;setConnecting(true);setError('');try{const value=await connectDrive(config);if(alive.current)setToken(value)}catch(e){failure(e)}finally{if(alive.current)setConnecting(false)}}
 async function chooseFolder(){
  if(!config||!token||busy)return;setPicking(true);pickerRef.current=true;setError('');
  try{const picked=await pickDriveFolder(config,token,folder?.id);if(picked&&alive.current){const link='https://drive.google.com/drive/folders/'+encodeURIComponent(picked.id)+(picked.resourceKey?'?resourcekey='+encodeURIComponent(picked.resourceKey):'');if(!await onLinkChange(link))throw new Error('Could not save the folder link to this project.')}}catch(e){failure(e)}finally{pickerRef.current=false;if(alive.current){setPicking(false);closeButton.current?.focus()}}
 }
 async function openFile(file:DriveFile){
  if(navigationBusy)return;if(mediaDirty&&!confirm('Discard unsaved file edits?'))return;
  setError('');clearMedia();
  if(file.shortcutDetails){try{const resolved=await api.current!.get(file.shortcutDetails.targetId);if(alive.current)await openFile(resolved)}catch(e){failure(e)}return}
  if(file.mimeType===DRIVE_FOLDER){await listFolder(file,[...trail,file]);return}
  setMedia({file});
  if(!isAudio(file)&&!isText(file))return;
  const limit=isText(file)?1024*1024:256*1024*1024;
  if(Number(file.size)>limit){setNotice(isText(file)?'This text file is too large for the inline editor. Open it in Google Drive.':'This audio file is over 256 MB. Use the Google preview or open it in Drive.');return}
  const controller=new AbortController();mediaController.current=controller;setMediaLoading(true);
  try{const blob=await api.current!.content(file,controller.signal);if(controller.signal.aborted||!alive.current)return;
   if(isText(file)){const text=await blob.text();if(controller.signal.aborted||!alive.current)return;setMedia({file,text});setTextDraft(text)}
   else{const src=URL.createObjectURL(blob);objectUrl.current=src;setMedia({file,url:src})}
  }catch(e){failure(e)}finally{if(mediaController.current===controller&&alive.current)setMediaLoading(false)}
 }
 async function transfer(selected:File[],target?:DriveFile,destination=folder){
  if(!api.current||!selected.length||!target&&!destination)return;
  if(!target){
   if(operationRef.current&&!uploadQueue.current?.running)return;
   const client=api.current;
   setError('');setNotice('');
   addDriveUploads(selected.map(file=>({file,destination:destination!,run:(progress,signal)=>client.upload(file,destination!.id,progress,signal)})));
   return;
  }
  if(operationRef.current)return;
  // Capture the upload destination and client once; browsing never redirects a batch.
  const client=api.current,sizes=selected.map(file=>file.size);
  operationRef.current=true;const controller=new AbortController();writeController.current=controller;
  setError('');setNotice('');setPercent(0);setUploadBatch({total:selected.length,completed:0,replacing:!!target});let completed=0;
  setOperation(target?'Replacing '+target.name:`Uploading ${selected.length} ${selected.length===1?'file':'files'} to ${destination!.name}`);
  try{
   for(const file of selected){
    await client.upload(file,destination?.id||'',value=>{const totalPercent=uploadBatchPercent(sizes,completed,value);if(alive.current)setPercent(previous=>Math.max(previous,totalPercent))},controller.signal,target?.id);
    completed++;
    if(alive.current){setPercent(uploadBatchPercent(sizes,completed));setUploadBatch({total:selected.length,completed,replacing:!!target})}
   }
   if(alive.current){
    setNotice(target?'File updated.':`${completed} ${completed===1?'file':'files'} uploaded${destination?' to '+destination.name:''}.`);setReplacement(null);
    const current=view.current;
    if(target){clearMedia();if(current.folder)await listFolder(current.folder,current.trail);else setFiles([await client.get(target.id)])}
    else if(current.folder&&current.folder.id===destination?.id&&!current.media)await listFolder(current.folder,current.trail);
   }
  }catch(e){if(controller.signal.aborted){if(alive.current)setNotice(`Transfer stopped. ${completed} of ${selected.length} files finished${destination?' in '+destination.name:''}.`)}else failure(e)}
  finally{operationRef.current=false;if(alive.current){setOperation('');setUploadBatch(null)}}
 }
 async function saveNewFolder(e:React.FormEvent){
  e.preventDefault();if(!api.current||!folder||operationRef.current||!folderName.trim())return;
  const client=api.current;
  let id=newFolderId.current;
  let created:DriveFile|undefined;
  newFolderId.current=null;setCreatingFolder(false);setFolderName('');setError('');
  writes.enqueue('Drive folder:'+folder.id,async()=>{
   id??=await client.reserveFolderId();
   created??=await client.createFolder(folder,folderName,id);
   if(settings.publicFolders)await client.shareFolderByLink(driveFileUrl(created));
   const item=created;
   if(alive.current&&view.current.folder?.id===folder.id)setFiles(old=>old.some(f=>f.id===item.id)?old:[item,...old]);
  });
 }
 async function trashFile(file:DriveFile){
  const isFolder=file.mimeType===DRIVE_FOLDER;
  if(busy||operationRef.current||!api.current||!confirm(isFolder?`Move “${file.name}” and its contents to Google Drive Trash? Record Room will not recreate it.`:`Move “${file.name}” to Google Drive Trash?`))return;
  const client=api.current;
  if(view.current.media?.file.id===file.id)clearMedia();
  setFiles(old=>old.filter(f=>f.id!==file.id));
  writes.enqueue('Drive:'+file.id,async()=>{
   await client.trash(file);
   if(alive.current)setFiles(old=>old.filter(f=>f.id!==file.id));
  });
 }
 async function copyItemLink(file:DriveFile){const kind=file.mimeType===DRIVE_FOLDER?'Folder':'File';try{await navigator.clipboard.writeText(driveFileUrl(file));setNotice(kind+' link copied.')}catch{setError('Could not copy the '+kind.toLowerCase()+' link. Please allow clipboard access and try again.')}}
 function saveRename(e:React.FormEvent){
  e.preventDefault();
  if(!rename||!name.trim()||operationRef.current||!api.current)return;
  const client=api.current,next={...rename,name:name.trim()};
  setRename(null);setError('');
  setFiles(old=>old.map(f=>f.id===next.id?next:f));
  setMedia(old=>old?.file.id===next.id?{...old,file:next}:old);
  writes.enqueue('Drive:'+next.id,async()=>{
   const updated=await client.rename(next.id,next.name);
   if(!alive.current)return;
   setFiles(old=>old.map(f=>f===next?updated:f));
   setMedia(old=>old?.file===next?{...old,file:updated}:old);
  });
 }
 async function saveText(){
  if(!media||media.text===undefined||!mediaDirty||operationRef.current)return;
  const latest=await api.current!.get(media.file.id).catch(e=>{failure(e);return null});if(!latest)return;
  if(latest.modifiedTime!==media.file.modifiedTime){setError('This file changed in Drive while you were editing. Copy your edits, then reopen the file before saving.');return}
  await transfer([new File([textDraft],media.file.name,{type:media.file.mimeType||'text/plain'})],media.file);
 }
 function clearDrag(){dragDepth.current=0;setDragging(false);setDropFolder(null);setDragFile(null);draggedFile.current=null;dragImage.current?.remove();dragImage.current=null}
 function acceptsDrop(target:DriveFile){return uploadAccepting&&!rename&&!creatingFolder&&!replacement&&target.mimeType===DRIVE_FOLDER&&target.capabilities?.canAddChildren===true}
 function startFileDrag(e:React.DragEvent,file:DriveFile){
  if(busy||!folder||file.mimeType===DRIVE_FOLDER||file.capabilities?.canMoveItemWithinDrive!==true||(e.target as HTMLElement).closest('.drive-icon-action')){e.preventDefault();return}
  draggedFile.current=file;setDragFile(file.id);setDropFolder(null);
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-session-drive-file',file.id);
  const clone=e.currentTarget.cloneNode(true) as HTMLElement;
  clone.className='drive-file-row drive-file-drag-image';clone.style.width=Math.min(e.currentTarget.getBoundingClientRect().width,400)+'px';
  clone.setAttribute('aria-hidden','true');document.body.appendChild(clone);dragImage.current=clone;e.dataTransfer.setDragImage(clone,24,24);
 }
 async function moveFile(file:DriveFile,target:DriveFile){
  if(!api.current||!folder||operationRef.current||!acceptsDrop(target))return;
  const client=api.current;
  setFiles(old=>old.filter(item=>item.id!==file.id));
  writes.enqueue('Drive:'+file.id,async()=>{
   await client.moveToSubfolder(file,folder,target);
   if(!alive.current)return;
   if(view.current.folder?.id===folder.id)setFiles(old=>old.filter(item=>item.id!==file.id));
   if(view.current.folder?.id===target.id)setFiles(old=>old.some(item=>item.id===file.id)?old:[...old,file]);
  });
 }
 function drop(e:React.DragEvent,target=folder){
  e.preventDefault();e.stopPropagation();const file=draggedFile.current;clearDrag();
  if(!target||!acceptsDrop(target))return;
  if(file){if(operationRef.current)return;if(target.id!==folder?.id)void moveFile(file,target);return}
  if(!e.dataTransfer.types.includes('Files'))return;
  const entries:FileSystemEntry[]=[],looseFiles:File[]=[];
  for(const item of Array.from(e.dataTransfer.items)){
   if(item.kind!=='file')continue;
   const entry=item.webkitGetAsEntry?.();
   if(entry)entries.push(entry);
   else{const file=item.getAsFile();if(file)looseFiles.push(file)}
  }
  if(!entries.some(entry=>entry.isDirectory)){
   void transfer(Array.from(e.dataTransfer.files),undefined,target);
   return;
  }
  const client=api.current;
  if(!client)return;
  setError('');setNotice('');
  const dropToken=token;
  void folderDropJobs(client,target,entries,looseFiles).then(jobs=>{
   if(currentDriveToken()===dropToken)addDriveUploads(jobs);
   else if(alive.current)setError('Google Drive connection changed. Drop the folder again to upload it.');
  }).catch(error=>{
   if(alive.current)failure(new Error('Could not read dropped folder: '+(error as Error).message));
  });
 }
 function folderDragOver(e:React.DragEvent,target:DriveFile){
  if(!draggedFile.current&&!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();e.stopPropagation();const allowed=acceptsDrop(target);e.dataTransfer.dropEffect=allowed?(draggedFile.current?'move':'copy'):'none';setDropFolder(allowed?target.id:null);
 }
 useEffect(()=>()=>{dragImage.current?.remove()},[]);
 const shown=files.filter(file=>file.name.toLowerCase().includes(query.toLowerCase()));
 return createPortal(<div className="drive-backdrop"><div ref={panel} className={'drive-window'+(dragging?' is-dragging':'')} role="dialog" aria-modal="true" aria-labelledby="drive-title" onDragEnter={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();dragDepth.current++;setDragging(true)}}} onDragLeave={()=>{if(--dragDepth.current<=0){setDragging(false);setDropFolder(null)}}} onDragOver={e=>{if(draggedFile.current||e.dataTransfer.types.includes('Files')){e.preventDefault();setDropFolder(null);e.dataTransfer.dropEffect=draggedFile.current?'none':folder&&acceptsDrop(folder)?'copy':'none'}}} onDrop={e=>drop(e)}>
  <div className="drive-window-head"><div><div className="eyebrow">SESSION FILES</div><h2 id="drive-title">Google Drive</h2></div><div className="drive-window-head-actions"><button type="button" className="drive-icon-action" aria-label="Copy Drive link" title="Copy Drive link" disabled={folder?.id===directoryRoot.id||(!folder&&!url)} onClick={async()=>{try{await navigator.clipboard.writeText(folder?driveFileUrl(folder):url);setNotice('Folder link copied.')}catch{setError('Could not copy the folder link. Please allow clipboard access and try again.')}}}><Copy size={18}/></button>{token&&<button type="button" className="drive-icon-action" aria-label="Disconnect and forget Google Drive" title="Disconnect and forget Google Drive" disabled={busy||connecting} onClick={async()=>{setConnecting(true);try{await disconnectDrive();api.current=null;setToken(null);setFiles([]);setTrail([]);clearMedia()}catch(e){failure(e)}finally{setConnecting(false)}}}><LogOut size={18}/></button>}<button ref={closeButton} type="button" className="drive-icon-action" aria-label="Close Google Drive" onClick={close}><X size={22}/></button></div></div>
  {error&&<div className="drive-error" role="alert">{error}</div>}
  {!token&&restoring?<div className="drive-empty" aria-busy="true"/>:!token?<div className="drive-connect"><FolderOpen size={54}/><h3>Your project files, right here.</h3><p>Connect the Google account that holds your deliverables to browse folders, upload files, and listen to audio.</p><p className="drive-consent">Google will ask for access to view and manage your Drive files. You control folder creation and sharing in Studio settings.</p><button className="primary" disabled={!config||connecting} onClick={connect}>{connecting?'Connecting…':configLoading?'Loading Google…':'Connect Google Drive'}</button>{!config&&!configLoading&&<button className="secondary" onClick={setup}>Retry setup</button>}</div>:<>
  <div className="drive-toolbar"><div className="drive-history-buttons"><button type="button" className="drive-icon-action" aria-label="Back in Google Drive" disabled={!canBack||navigationBusy} onClick={()=>driveHistory.current?.back()}><ArrowLeft size={18}/></button><button type="button" className="drive-icon-action" aria-label="Forward in Google Drive" disabled={!canForward||navigationBusy} onClick={()=>driveHistory.current?.forward()}><ArrowRight size={18}/></button></div><div className="drive-breadcrumbs">{media?<button onClick={()=>{if(!mediaDirty||confirm('Discard unsaved file edits?'))clearMedia()}}><ArrowLeft size={16}/> Files</button>:trail.length?trail.map((part,index)=><span key={part.id}>{index>0&&<ChevronRight size={13}/>}<button disabled={navigationBusy} aria-current={index===trail.length-1?'location':undefined} onClick={()=>listFolder(part,trail.slice(0,index+1))}>{part.name}</button></span>):<span>Project files</span>}</div><div className="drive-tool-actions">{!managed&&<button className="secondary" disabled={busy||!config} onClick={chooseFolder}><FolderOpen size={15}/> Change folder</button>}{folder&&<button className="secondary" disabled={navigationBusy} onClick={()=>listFolder(folder,trail)} aria-label="Refresh folder"><RefreshCw size={16}/></button>}<button className="secondary" disabled={busy||!folder?.capabilities?.canAddChildren} onClick={()=>{newFolderId.current=null;setFolderName('');setCreatingFolder(true);setError('')}}><FolderPlus size={15}/> Create folder</button><button className="primary" disabled={!uploadAccepting||!folder?.capabilities?.canAddChildren} onClick={()=>uploadInput.current?.click()}><Upload size={15}/> Upload</button><input ref={uploadInput} type="file" multiple hidden onChange={e=>{const selected=Array.from(e.target.files||[]);e.target.value='';void transfer(selected)}}/></div></div>
  {syncError&&<div className="drive-error" role="alert">{syncError} <button className="secondary" disabled={!!syncRunning} onClick={onRetry}>Retry folder setup</button></div>}{notice&&<p className="drive-notice" role="status">{notice}</p>}
  {operation&&<div className="drive-transfer" role="status"><span>{operation}</span>{operation.startsWith('Uploading')||operation.startsWith('Replacing')?<><progress aria-label="Overall upload progress" max={100} value={percent}/>{uploadBatch&&<span>{uploadBatch.completed} of {uploadBatch.total} files</span>}<span>{percent}%</span><button className="secondary" onClick={()=>{if(uploadQueue.current?.running)uploadQueue.current.cancel();else writeController.current?.abort()}}>Cancel</button></>:null}</div>}
  {media?<div className="drive-file-preview"><div className="drive-file-heading"><div><h3>{media.file.name}</h3><span>{readableSize(media.file.size)}</span></div><div><button className="secondary" disabled={busy||!media.file.capabilities?.canEdit} onClick={()=>{setRename(media.file);setName(media.file.name)}}><Pencil size={14}/> Rename</button><button type="button" className="secondary" disabled={busy||!media.file.capabilities?.canTrash} onClick={()=>void trashFile(media.file)}><Trash2 size={14}/> Delete file</button><a className="secondary" href={driveFileUrl(media.file)} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/> Open in Google</a></div></div>
   {mediaLoading?<div className="drive-empty">Loading file…</div>:media.url?<div className="drive-audio"><Music2 size={56}/><audio key={media.url} controls preload="metadata" src={media.url} onError={()=>setError('Your browser cannot play this audio format. Open it in Google Drive or download the file.')} aria-label={'Play '+media.file.name}/><a className="secondary" href={media.url} download={media.file.name}><Download size={16}/> Download</a></div>:media.text!==undefined?<div className="drive-text-editor"><textarea aria-label={'Edit '+media.file.name} value={textDraft} readOnly={!media.file.capabilities?.canEdit} disabled={!!operation} onChange={e=>setTextDraft(e.target.value)}/><button className="primary" disabled={busy||!mediaDirty||!media.file.capabilities?.canEdit} onClick={saveText}>Save file changes</button></div>:<><iframe title={'Preview '+media.file.name} src={'https://drive.google.com/file/d/'+encodeURIComponent(media.file.id)+'/preview'+(media.file.resourceKey?'?resourcekey='+encodeURIComponent(media.file.resourceKey):'')} allow="autoplay; fullscreen" referrerPolicy="strict-origin-when-cross-origin"/><p className="drive-preview-hint">If Google cannot preview this file, use Open in Google. Google Docs and Sheets use Google’s own editors.</p></>}
   {!media.file.mimeType.startsWith('application/vnd.google-apps.')&&media.file.capabilities?.canEdit&&<div className="drive-replace"><button className="secondary" disabled={busy} onClick={()=>replaceInput.current?.click()}>Replace file contents</button><input ref={replaceInput} type="file" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)setReplacement({target:media.file,file})}}/>{replacement&&<div><p>Replace the contents of <strong>{replacement.target.name}</strong> with <strong>{replacement.file.name}</strong>?</p><button className="secondary" disabled={busy} onClick={()=>setReplacement(null)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>transfer([replacement.file],replacement.target)}>Replace contents</button></div>}</div>}
  </div>:<div className="drive-file-browser"><input className="drive-search" type="search" aria-label="Filter files in this folder" placeholder="Filter this folder…" value={query} onChange={e=>setQuery(e.target.value)}/><div className="drive-file-list" aria-busy={loading}>{loading&&!files.length?<div className="drive-empty">Loading your files…</div>:!shown.length?<div className="drive-empty"><FolderOpen size={38}/><p>{missingFolder?'This folder is no longer available in Google Drive.':query?'No matching files.':folder?.id===directoryRoot.id?'No client folders yet.':folder?'This folder is empty. Drop files here to upload.':managed?'Your project folders will appear here after automatic setup.':'Choose a project folder to get started.'}</p></div>:shown.map(file=><div className={'drive-file-row'+(dropFolder===file.id?' is-drop-target':'')+(dragFile===file.id?' is-file-dragging':'')} key={file.id} draggable={!busy&&!!folder&&file.mimeType!==DRIVE_FOLDER&&file.capabilities?.canMoveItemWithinDrive===true} onDragStart={e=>startFileDrag(e,file)} onDragEnd={clearDrag} onDragOver={file.mimeType===DRIVE_FOLDER?e=>folderDragOver(e,file):undefined} onDrop={file.mimeType===DRIVE_FOLDER?e=>drop(e,file):undefined} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDropFolder(current=>current===file.id?null:current)}}><button className="drive-file-open" disabled={navigationBusy} onClick={()=>{if(!draggedFile.current)void openFile(file)}}>{file.mimeType===DRIVE_FOLDER?<Folder size={22}/>:isAudio(file)?<Music2 size={22}/>:<FileText size={22}/>}<span><strong>{file.name}</strong><small>{file.mimeType===DRIVE_FOLDER?'Folder':readableSize(file.size)||'Google file'}</small></span></button><button type="button" className="drive-icon-action" aria-label={'Copy link to '+file.name} title={file.mimeType===DRIVE_FOLDER?'Copy folder link':'Copy file link'} onClick={()=>copyItemLink(file)}><Copy size={15}/></button><span className="drive-file-date">{file.modifiedTime?new Date(file.modifiedTime).toLocaleDateString():''}</span><button className="drive-icon-action" disabled={busy||!file.capabilities?.canEdit} aria-label={'Rename '+file.name} onClick={()=>{setRename(file);setName(file.name)}}><Pencil size={15}/></button><button type="button" className="drive-icon-action" disabled={busy||!file.capabilities?.canTrash} aria-label={'Delete '+file.name} title={file.mimeType===DRIVE_FOLDER?'Move folder to Trash':'Delete file (move to Trash)'} onClick={()=>void trashFile(file)}><Trash2 size={15}/></button></div>)}</div>{nextPage&&folder&&<button className="secondary drive-load-more" disabled={navigationBusy||loading} onClick={()=>listFolder(folder,trail,nextPage)}>Load more files</button>}</div>}
  <div className="drive-window-footer"><span>{folder?.capabilities?.canAddChildren?'Drop files or folders here to upload.':''}</span>{token&&<DriveStorage token={token}/>}</div>
  </>}
  {(dragging||dragFile)&&<div className="drive-drop-hint" role="status">{dropFolder?`${dragFile?'Move':'Upload'} to ${files.find(file=>file.id===dropFolder)?.name}`:dragFile?'Drop onto a subfolder to move':folder&&acceptsDrop(folder)?'Drop here to upload, or onto a folder':'Drop onto a writable folder'}</div>}

  {creatingFolder&&<div className="drive-rename-overlay"><form onSubmit={saveNewFolder}><h3>Create folder</h3><input autoFocus aria-label="Folder name" placeholder="Folder name" maxLength={255} required value={folderName} disabled={!!operation} onChange={e=>{setFolderName(e.target.value);newFolderId.current=null}}/>{error&&<p className="late" role="alert">{error}</p>}<div><button type="button" className="secondary" disabled={!!operation} onClick={()=>{setCreatingFolder(false);newFolderId.current=null}}>Cancel</button><button className="primary" disabled={!!operation||!folderName.trim()}>Create folder</button></div></form></div>}
  {rename&&<div className="drive-rename-overlay"><form onSubmit={saveRename}><h3>Rename file</h3><input autoFocus aria-label="File name" maxLength={255} required value={name} disabled={!!operation} onChange={e=>setName(e.target.value)}/><div><button type="button" className="secondary" disabled={!!operation} onClick={()=>setRename(null)}>Cancel</button><button className="primary" disabled={!!operation||!name.trim()}>Save name</button></div></form></div>}
 </div></div>,document.body);
}
