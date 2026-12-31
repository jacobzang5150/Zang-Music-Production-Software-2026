import {DriveApi,DriveError,DRIVE_FOLDER,DRIVE_FIELDS,parseDriveLink,type DriveFile} from './drive-files.ts';
import type {FolderReservation} from './drive-folders-schema.ts';
export const normalizeFolderName=(name:string)=>name.trim().normalize('NFKC').toLowerCase();
export function missingDriveFolder(error:unknown){
 return error instanceof DriveError&&error.status===404;
}
type FolderProject={deliverablesUrl?:string;deliveredAt?:string|null;paymentReceivedAt?:string|null;driveSharingProcessedUrl?:string};
export function shouldSyncDrive(project:FolderProject){return !(project.deliveredAt&&project.paymentReceivedAt)}
// Only retry creation for IDs this browser reserved but has never seen in Drive.
const pendingIds=new Set<string>();
function creationPending(id:string){
 try{return pendingIds.has(id)||localStorage.getItem('rr-drive-pending:'+id)==='1'}catch{return pendingIds.has(id)}
}
function markPending(id:string,pending:boolean){
 if(pending)pendingIds.add(id);else pendingIds.delete(id);
 try{if(pending)localStorage.setItem('rr-drive-pending:'+id,'1');else localStorage.removeItem('rr-drive-pending:'+id)}catch{/* In-memory retries still work. */}
}
// The saved link is the durable completion marker, including links created before this rule.
export function needsDriveFolderSetup(project:FolderProject){return shouldSyncDrive(project)&&!project.deliverablesUrl?.trim()}
export function needsDriveLinkSharing(project:FolderProject){return shouldSyncDrive(project)&&!!project.deliverablesUrl&&!!parseDriveLink(project.deliverablesUrl)&&project.driveSharingProcessedUrl!==project.deliverablesUrl}
const quote=(value:string)=>value.replace(/['\\]/g,'\\$&');
export async function folderKey(account:string,key:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([account,key])));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
export async function folderRequest<T>(method:string,body?:unknown):Promise<T>{
 const r=await fetch('/api/drive/folders',{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const data=await r.json() as T&{error?:string};if(!r.ok)throw new Error(data.error||'Could not save Drive folder setup.');return data as T;
}
export async function listClientFolders(api:DriveApi,signal:AbortSignal) {
 const about=await (await api.request('about?fields=user(permissionId)',{signal})).json() as {user?:{permissionId?:string}};
 const account=about.user?.permissionId;
 if(!account)throw new Error('Could not identify your Google Drive account.');
 const records=await folderRequest<FolderReservation[]>('GET');
 const matches=await Promise.all(records.filter(r=>r.account===account).map(async r=>
  r.id===await folderKey(account,'client:'+normalizeFolderName(r.name))?r.folderId:null));
 const ids=[...new Set(matches.filter((id):id is string=>id!==null))],files:DriveFile[]=[];
 for(let i=0;i<ids.length;i+=6){
  signal.throwIfAborted();
  const batch=await Promise.all(ids.slice(i,i+6).map(async id=>{
   try{return await api.get(id,signal)}catch(e){if(e instanceof DriveError&&(e.status===404||(e.status===403&&!/limit|quota/i.test(e.message))))return null;throw e}
  }));
  for(const file of batch)if(file&&!file.trashed&&file.mimeType===DRIVE_FOLDER)files.push(file);
 }
 return files.sort((a,b)=>a.name.localeCompare(b.name));
}
/** Supabase elects one pre-generated Drive ID before any create request is sent. */
export class DriveFolderSetup{
 api:DriveApi;account='';root='';records=new Map<string,FolderReservation>();verified=new Map<string,DriveFile>();
 folderNames:string[];constructor(api:DriveApi,folderNames=['EDITS','MIXES','MASTERS']){this.api=api;this.folderNames=folderNames}
 async initialize(){
  const about=await (await this.api.request('about?fields=user(permissionId)')).json() as {user:{permissionId:string}};
  if(!about.user?.permissionId)throw new Error('Could not identify your Google Drive account.');this.account=about.user.permissionId;
  this.root=(await this.api.get('root')).id;
  const records=await folderRequest<FolderReservation[]>('GET');for(const record of records)if(record.account===this.account)this.records.set(record.id,record);
 }
 async master(recover=false){return (await this.ensure('workspace:root','Record Room',this.root,false,recover)).file}
 async relocate(file:DriveFile,parent:string){
  if(file.parents?.includes(parent))return file;
  if(file.id===parent)throw Error('Client folder and workspace folder must differ.');
  const params=new URLSearchParams({supportsAllDrives:'true',fields:DRIVE_FIELDS,addParents:parent});
  if(file.parents?.length)params.set('removeParents',file.parents.join(','));
  const moved=await (await this.api.request('files/'+encodeURIComponent(file.id)+'?'+params,{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{}'})).json() as DriveFile;
  this.verified.set(moved.id,moved);return moved
 }
 async organize(){
  const clients=[];
  for(const r of this.records.values())if(r.id===await folderKey(this.account,'client:'+normalizeFolderName(r.name)))clients.push(r.folderId);
  if(!clients.length)return;
  const root=await this.master();if(root.appProperties?.rrOrganized==='1')return;
  for(const id of new Set(clients)){
   let f:DriveFile;try{f=await this.api.get(id)}catch(e){if(e instanceof DriveError&&e.status===404)continue;throw e}
   if(!f.trashed&&f.mimeType===DRIVE_FOLDER)await this.relocate(f,root.id)
  }
  await this.api.request('files/'+encodeURIComponent(root.id)+'?supportsAllDrives=true',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({appProperties:{rrOrganized:'1'}})})
 }
 async client(name:string,recover=false){
  const master=await this.master(recover);
  const r=await this.ensure('client:'+normalizeFolderName(name),name.trim(),master.id,true,recover);
  return {...r,file:await this.relocate(r.file,master.id)}
 }
 async find(name:string,parent?:string){
  let pageToken:string|undefined;
  do{
   const params=new URLSearchParams({q:`mimeType = '${DRIVE_FOLDER}' and trashed = false and ${parent?`'${quote(parent)}' in parents`:"'me' in owners"}`,fields:`nextPageToken,files(${DRIVE_FIELDS})`,pageSize:'1000',orderBy:'createdTime',supportsAllDrives:'true',includeItemsFromAllDrives:'true'});
   if(pageToken)params.set('pageToken',pageToken);
   const result=await (await this.api.request('files?'+params)).json() as {files:DriveFile[];nextPageToken?:string};
   const match=result.files.find(file=>file.mimeType===DRIVE_FOLDER&&file.name===name);if(match)return match;pageToken=result.nextPageToken;
  }while(pageToken);
 }
 async reserve(id:string,name:string,parent:string,client:boolean,previous?:FolderReservation){
  // Reuse only an exact folder name in its destination (or a legacy client at My Drive root).
  const existing=await this.find(name,parent)||(client?await this.find(name,this.root):undefined);
  const generated=existing?existing.id:((await (await this.api.request('files/generateIds?count=1&space=drive&type=files')).json()) as {ids:string[]}).ids[0];
  if(!generated)throw new Error('Google could not reserve a folder ID. Please retry.');
  const reservation=await folderRequest<FolderReservation>('PUT',{id,account:this.account,folderId:generated,parent:existing?.parents?.[0]||parent,name,mayCreate:!existing,pending:!existing,...(previous?{expectedFolderId:previous.folderId}:{})});
  this.records.set(id,reservation);
  return reservation;
 }
 async ensure(key:string,name:string,parent:string,client=false,recover=false):Promise<{file:DriveFile;reservation:FolderReservation}>{
  const id=await folderKey(this.account,key);
  let reservation=this.records.get(id)||await this.reserve(id,name,parent,client);
  // A new project may need a replacement workspace/client directory. Never restore
  // a deleted linked project's folder or its children; those aren't ancestors.
  for(let attempt=0;attempt<4;attempt++){
   let file=this.verified.get(reservation.folderId);
   if(!file){
    try{file=await this.api.get(reservation.folderId)}catch(e){
     if(!missingDriveFolder(e))throw e;
     if(reservation.mayCreate&&(reservation.pending===true||creationPending(reservation.folderId))){
      try{
       file=await (await this.api.request('files?supportsAllDrives=true&fields='+encodeURIComponent(DRIVE_FIELDS),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:reservation.folderId,name:reservation.name,mimeType:DRIVE_FOLDER,parents:[reservation.parent],appProperties:{sessionFolder:id}})})).json() as DriveFile;
      }catch(createError){
       // A concurrent device or lost response may have created this exact ID.
       if(createError instanceof DriveError&&createError.status!==409)throw createError;
       file=await this.api.get(reservation.folderId);
      }
     }else if(recover){
      reservation=await this.reserve(id,name,parent,client,reservation);continue;
     }else throw e;
    }
    if(file.trashed){
     markPending(reservation.folderId,false);
     if(!recover)throw new DriveError('Folder is in Drive Trash.',404);
     reservation=await this.reserve(id,name,parent,client,reservation);continue;
    }
    if(file.mimeType!==DRIVE_FOLDER||file.capabilities?.canAddChildren===false)throw new Error(`Cannot add files to “${file.name}”. Check this folder’s Drive permissions.`);
    if(!client&&!file.parents?.includes(parent))throw new Error(`“${file.name}” was moved out of its client/project folder. Move it back, then retry.`);
    if(reservation.pending===true||creationPending(reservation.folderId)){
     const previous=reservation;
     reservation=await folderRequest<FolderReservation>('PUT',{...reservation,mayCreate:false,pending:false,expectedFolderId:reservation.folderId});
     this.records.set(id,reservation);
     markPending(previous.folderId,false);
     if(reservation.folderId!==file.id)continue;
    }
    this.verified.set(file.id,file);
   }
   return {file,reservation};
  }
  throw new Error('Drive folder assignment changed. Please retry.');
 }
 async moveProjectToClient(folderId:string,clientName:string){
  // Read the linked folder first: deleted projects never trigger creation.
  const project=await this.api.get(folderId);
  if(project.trashed)return null;
  if(project.mimeType!==DRIVE_FOLDER)throw new Error('The project link must point to a folder.');
  const parentId=project.parents?.[0];
  if(parentId){
   const parent=await this.api.get(parentId);
   if(!parent.trashed&&normalizeFolderName(parent.name)===normalizeFolderName(clientName))return {project,parent};
  }
  const {file:parent}=await this.client(clientName);
  if(parent.id===project.id)throw new Error('The client folder cannot be the project folder itself.');
  if(normalizeFolderName(parent.name)!==normalizeFolderName(clientName))throw new Error('The saved client folder has been renamed in Drive. Restore its client name before moving this project.');
  const params=new URLSearchParams({supportsAllDrives:'true',fields:DRIVE_FIELDS,addParents:parent.id});
  const previous=(project.parents||[]).filter(id=>id!==parent.id);
  if(previous.length)params.set('removeParents',previous.join(','));
  const moved=await (await this.api.request('files/'+encodeURIComponent(project.id)+'?'+params,{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{}'})).json() as DriveFile;
  return {project:moved,parent};
 }
 async project(project:{id:string;client:string;name:string}){
  // Revalidate ancestors for every new project, even when setup stays open in one tab.
  this.verified.clear();
  const client=await this.client(project.client,true);
  const folder=await this.ensure('project:'+project.id,project.name.trim(),client.file.id);
  for(const name of this.folderNames){
   try{await this.ensure('child:'+folder.file.id+':'+name,name,folder.file.id)}
   catch(error){if(!missingDriveFolder(error))throw error}
  }
  return folder;
 }
}
