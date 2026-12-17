import {z} from 'zod';
import {DRIVE_FOLDER,DriveError,parseDriveLink,type DriveFile} from './drive-files.ts';
import {ARTIST_AUDIO_LIMIT,artistDriveShortcut,validArtistFileId,type ArtistDriveRequest} from './artist-drive.ts';

const fileId=z.string().refine(validArtistFileId);
export const artistDriveRequestSchema=z.object({
 token:z.string().regex(/^[a-f0-9]{64}$/),project:z.string().min(1).max(80),
 action:z.enum(['root','list','content']),path:z.array(fileId).min(1).max(25).optional(),pageToken:z.string().max(4096).optional()
}).strict().refine(x=>x.action==='root'?!x.path&&!x.pageToken:!!x.path&&(x.action==='list'||!x.pageToken));

type Permission={type?:string;role?:string;deleted?:boolean;view?:string};
type Restrictions={restrictedForReaders?:boolean;restrictedForWriters?:boolean};
type DriveMetadata=DriveFile&{inheritedPermissionsDisabled?:boolean;permissions?:Permission[];copyRequiresWriterPermission?:boolean;downloadRestrictions?:{itemDownloadRestriction?:Restrictions;effectiveDownloadRestrictionWithContext?:Restrictions};driveId?:string};
const FIELDS='id,name,mimeType,size,modifiedTime,trashed,resourceKey,parents,driveId,inheritedPermissionsDisabled,permissions(type,role,deleted,view),capabilities(canDownload),copyRequiresWriterPermission,downloadRestrictions,shortcutDetails(targetId,targetMimeType)';
const publicPermission=(permissions:Permission[])=>permissions.some(p=>!p.deleted&&!p.view&&p.type==='anyone'&&['reader','commenter','writer'].includes(p.role||''));
const downloadable=(f:DriveMetadata)=>f.capabilities?.canDownload===true&&f.copyRequiresWriterPermission!==true&&!f.downloadRestrictions?.itemDownloadRestriction?.restrictedForReaders&&!f.downloadRestrictions?.effectiveDownloadRestrictionWithContext?.restrictedForReaders&&!f.driveId&&f.mimeType!==DRIVE_FOLDER&&!f.mimeType.startsWith('application/vnd.google-apps.')&&Number.isFinite(Number(f.size))&&Number(f.size)<=ARTIST_AUDIO_LIMIT;
const unavailable=()=>new DriveError('This item is unavailable in Artist view.',403);

/** The saved owner connection can never act as a general Drive proxy.
 * Revalidate the saved sharing policy and full root-relative chain on each call.
 * No private metadata, credential, arbitrary URL or Google response is passed through. */
export class PublicArtistDrive {
 private readonly rootId:string;
 private readonly keys=new Map<string,string>();
 private readonly accessToken:string;private readonly fetcher:typeof fetch;private readonly linkSharingEnabled:boolean;
 constructor(url:string,accessToken:string,fetcher:typeof fetch=fetch,linkSharingEnabled=false){
  this.accessToken=accessToken;this.fetcher=fetcher;this.linkSharingEnabled=linkSharingEnabled;
  const root=parseDriveLink(url);if(!root||!validArtistFileId(root.id))throw unavailable();
  this.rootId=root.id;this.remember(root.id,root.resourceKey);
 }
 private remember(id:string,key?:string){if(key&&/^[\w-]{1,512}$/.test(key))this.keys.set(id,key)}
 private async request(path:string,params:URLSearchParams,signal?:AbortSignal){
  const headers=new Headers({Authorization:'Bearer '+this.accessToken});
  if(this.keys.size)headers.set('X-Goog-Drive-Resource-Keys',[...this.keys].map(([id,key])=>id+'/'+key).join(','));
  const fetcher=this.fetcher;const result=await fetcher('https://www.googleapis.com/drive/v3/'+path+'?'+params,{method:'GET',headers,signal,cache:'no-store',redirect:'error'});
  if(!result.ok){if([403,404].includes(result.status))throw unavailable();throw new DriveError('Google Drive is temporarily unavailable. Please retry.',503)}
  return result;
 }
 private async get(id:string,signal?:AbortSignal){
  const f=await (await this.request('files/'+encodeURIComponent(id),new URLSearchParams({fields:FIELDS,supportsAllDrives:'true'}),signal)).json() as DriveMetadata;
  if(f.id!==id||f.trashed||artistDriveShortcut(f)||typeof f.name!=='string'||typeof f.mimeType!=='string')throw unavailable();
  this.remember(id,f.resourceKey);return f;
 }
 private async isPublic(file:DriveMetadata,signal?:AbortSignal){
  if(file.permissions!==undefined&&!file.driveId)return publicPermission(file.permissions);
  // Shared-drive items may omit the permissions projection; query the effective permissions.
  let pageToken:string|undefined;
  do{
   const q=new URLSearchParams({supportsAllDrives:'true',pageSize:'100',fields:'nextPageToken,permissions(type,role,deleted,view)'});
   if(pageToken)q.set('pageToken',pageToken);
   const result=await (await this.request('files/'+encodeURIComponent(file.id)+'/permissions',q,signal)).json() as {permissions?:Permission[];nextPageToken?:string};
   if(publicPermission(result.permissions||[]))return true;
   pageToken=result.nextPageToken;
  }while(pageToken);
  return false;
 }
 /**
  * A valid Artist share plus the producer's existing link-sharing setting
  * explicitly grants read-only access to the linked project. Ordinary descendants
  * inherit it; no extra per-file approval. Explicit limited-access folders and
  * shared-drive organization restrictions are not bypassed.
  */
 private async canView(file:DriveMetadata,hasAuthorizedParent:boolean,signal?:AbortSignal){
  if(this.linkSharingEnabled&&!file.driveId&&file.inheritedPermissionsDisabled!==true&&
     (file.id===this.rootId||hasAuthorizedParent))return true;
  return this.isPublic(file,signal);
 }
 private project(file:DriveMetadata):DriveFile{
  return {id:file.id,name:file.name,mimeType:file.mimeType,size:file.size,modifiedTime:file.modifiedTime,resourceKey:file.resourceKey,capabilities:{canDownload:downloadable(file)}};
 }
 private async verify(path:string[],signal?:AbortSignal){
  if(path[0]!==this.rootId||new Set(path).size!==path.length||path.length>25||!path.every(validArtistFileId))throw unavailable();
  let previous:DriveMetadata|undefined;
  for(const id of path){
   const file=await this.get(id,signal);
   if(previous&&(previous.mimeType!==DRIVE_FOLDER||!file.parents?.includes(previous.id)))throw unavailable();
   if(!await this.canView(file,!!previous,signal))throw unavailable();
   previous=file;
  }
  return previous!;
 }
 async execute(input:ArtistDriveRequest,signal?:AbortSignal):Promise<Response>{
  const file=await this.verify(input.action==='root'?[this.rootId]:input.path||[],signal);
  if(input.action==='root')return Response.json(this.project(file));
  if(input.action==='content'){
   if(!downloadable(file))throw new DriveError('This file cannot be downloaded in Artist view.',403);
   const response=await this.request('files/'+encodeURIComponent(file.id),new URLSearchParams({alt:'media',supportsAllDrives:'true'}),signal);
   // Stream only inert bytes. Never relay upstream headers or redirects.
   return new Response(response.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment','X-Content-Type-Options':'nosniff'}});
  }
  if(file.mimeType!==DRIVE_FOLDER)throw unavailable();
  const params=new URLSearchParams({q:"'"+file.id+"' in parents and trashed = false",fields:'nextPageToken,files('+FIELDS+')',pageSize:'100',orderBy:'folder,name',supportsAllDrives:'true',includeItemsFromAllDrives:'true'});
  if(input.pageToken)params.set('pageToken',input.pageToken);
  const result=await (await this.request('files',params,signal)).json() as {files?:DriveMetadata[];nextPageToken?:string};
  const visible:DriveFile[]=[];
  for(const child of result.files||[]){
   if(!validArtistFileId(child.id)||child.trashed||artistDriveShortcut(child)||!child.parents?.includes(file.id)||typeof child.name!=='string'||typeof child.mimeType!=='string')continue;
   this.remember(child.id,child.resourceKey);
   try{if(await this.canView(child,true,signal))visible.push(this.project(child))}catch(e){if(!(e instanceof DriveError)||e.status!==403)throw e}
  }
  return Response.json({files:visible,nextPageToken:result.nextPageToken});
 }
}
