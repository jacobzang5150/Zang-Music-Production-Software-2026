import {DRIVE_FOLDER,DriveError,parseDriveLink,type DriveFile} from './drive-files.ts';

const FILE_FIELDS='id,name,mimeType,size,modifiedTime,trashed,resourceKey,capabilities(canDownload),shortcutDetails';
const FILE_ID=/^[\w-]{1,200}$/;
const RESOURCE_KEY=/^[\w-]{1,512}$/;
const SHORTCUT='application/vnd.google-apps.shortcut';
export const artistDriveShortcut=(file:DriveFile)=>file.mimeType===SHORTCUT||!!file.shortcutDetails;
export const ARTIST_AUDIO_LIMIT=256*1024*1024;
export const ARTIST_TEXT_LIMIT=1024*1024;

/**
 * Only the project's linked root and the files returned from its child listings
 * are navigable. Requests use a publicly shareable browser API key or the
 * artist's own read-only Google token. Never use the studio owner's OAuth token.
 */
export class ArtistDriveApi{
 private readonly rootId:string;
 private readonly known=new Map<string,DriveFile>();
 private readonly keys=new Map<string,string>();
 private readonly apiKey:string;
 private readonly artistToken?:string;
 private readonly fetcher:typeof fetch;
 constructor(url:string,apiKey:string,artistToken?:string,fetcher:typeof fetch=fetch){
  this.apiKey=apiKey;this.artistToken=artistToken;this.fetcher=fetcher;
  const root=parseDriveLink(url);
  if(!root||!FILE_ID.test(root.id)||root.id==='root')throw new DriveError('This project needs a valid Google Drive folder link.');
  this.rootId=root.id;
  if(root.resourceKey&&RESOURCE_KEY.test(root.resourceKey))this.keys.set(root.id,root.resourceKey);
 }
 private remember(file:DriveFile){
  if(!FILE_ID.test(file.id)||file.trashed)return;
  this.known.set(file.id,file);
  if(file.resourceKey&&RESOURCE_KEY.test(file.resourceKey))this.keys.set(file.id,file.resourceKey);
 }
 private async request(path:string,params:URLSearchParams,resourceId:string,signal?:AbortSignal){
  if(!this.artistToken&&!this.apiKey)throw new DriveError('Google Drive access is not configured.',503);
  const headers=new Headers();
  if(this.artistToken)headers.set('Authorization','Bearer '+this.artistToken);
  else params.set('key',this.apiKey);
  if(this.keys.size){
   const entries=[...new Set([this.rootId,resourceId])].flatMap(id=>{const key=this.keys.get(id);return key?[id+'/'+key]:[]});
   if(entries.length)headers.set('X-Goog-Drive-Resource-Keys',entries.join(','));
  }
  let result:Response;
  try{result=await this.fetcher('https://www.googleapis.com/drive/v3/'+path+'?'+params,{
   method:'GET',headers,signal,credentials:'omit',cache:'no-store',referrerPolicy:'origin'
  })}catch(e){if(signal?.aborted)throw e;throw new DriveError('Could not reach Google Drive. Please check your connection and retry.',503)}
  if(!result.ok){
   const status=result.status;
   const message=status===401?'Google access expired. Sign in again.':status===403||status===404?'This item is unavailable or requires Google Drive access.':status===429?'Google Drive is busy. Please try again shortly.':'Google Drive could not load this item. Please retry.';
   throw new DriveError(message,status);
  }
  return result;
 }
 async root(signal?:AbortSignal):Promise<DriveFile>{
  const file=await (await this.request('files/'+encodeURIComponent(this.rootId),new URLSearchParams({fields:FILE_FIELDS,supportsAllDrives:'true'}),this.rootId,signal)).json() as DriveFile;
  if(file.id!==this.rootId||file.trashed)throw new DriveError('This project folder is no longer available.',404);
  if(artistDriveShortcut(file))throw new DriveError('This link points to a shortcut. Ask your producer for the original project folder.');
  this.remember(file);
  return file;
 }
 async list(id:string,pageToken?:string,signal?:AbortSignal):Promise<{files:DriveFile[];nextPageToken?:string}>{
  const folder=this.known.get(id);
  if(!folder||folder.mimeType!==DRIVE_FOLDER||artistDriveShortcut(folder))throw new DriveError('That folder is outside the shared project.',403);
  const params=new URLSearchParams({q:"'"+id+"' in parents and trashed = false",fields:"nextPageToken,files("+FILE_FIELDS+")",pageSize:'100',orderBy:'folder,name',supportsAllDrives:'true',includeItemsFromAllDrives:'true'});
  if(pageToken)params.set('pageToken',pageToken);
  const result=await (await this.request('files',params,id,signal)).json() as {files:DriveFile[];nextPageToken?:string};
  const files=(result.files||[]).filter(f=>FILE_ID.test(f.id)&&!f.trashed&&typeof f.name==='string'&&typeof f.mimeType==='string');
  files.forEach(file=>this.remember(file));
  return {files,nextPageToken:result.nextPageToken};
 }
 async content(id:string,signal?:AbortSignal):Promise<Blob>{
  const file=this.known.get(id);
  if(!file||artistDriveShortcut(file)||file.mimeType.startsWith('application/vnd.google-apps.'))throw new DriveError('This item is not available for download in Artist view.',403);
  if(file.capabilities?.canDownload===false)throw new DriveError('The Google Drive owner has disabled downloads for this file.',403);
  const response=await this.request('files/'+encodeURIComponent(id),new URLSearchParams({alt:'media',supportsAllDrives:'true'}),id,signal);
  return response.blob();
 }
}
export function artistDrivePreview(file:DriveFile){
 return 'https://drive.google.com/file/d/'+encodeURIComponent(file.id)+'/preview'+(file.resourceKey&&RESOURCE_KEY.test(file.resourceKey)?'?resourcekey='+encodeURIComponent(file.resourceKey):'');
}
