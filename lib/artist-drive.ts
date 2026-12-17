import {DRIVE_FOLDER,DriveError,type DriveFile} from './drive-files.ts';

export const ARTIST_AUDIO_LIMIT=256*1024*1024;
export const ARTIST_TEXT_LIMIT=1024*1024;
export const artistDriveShortcut=(file:DriveFile)=>file.mimeType==='application/vnd.google-apps.shortcut'||!!file.shortcutDetails;
export const validArtistFileId=(value:unknown):value is string=>typeof value==='string'&&/^[\w-]{1,200}$/.test(value)&&value!=='root';
export function artistDrivePreview(file:DriveFile){
 return 'https://drive.google.com/file/d/'+encodeURIComponent(file.id)+'/preview'+(file.resourceKey&&/^[\w-]{1,512}$/.test(file.resourceKey)?'?resourcekey='+encodeURIComponent(file.resourceKey):'');
}
export type ArtistDriveRequest={token:string;project:string;action:'root'|'list'|'content';path?:string[];pageToken?:string};

/** The browser only ever calls Record Room. Each request carries its share
 * grant; the API independently checks the current project and folder chain. */
export class ArtistDriveApi{
 private readonly paths=new Map<string,string[]>();
 private readonly files=new Map<string,DriveFile>();
 private readonly token:string;private readonly project:string;private readonly fetcher:typeof fetch;
 constructor(token:string,project:string,fetcher:typeof fetch=(input,init)=>fetch(input,init)){this.token=token;this.project=project;this.fetcher=fetcher}
 private async request(action:ArtistDriveRequest['action'],path?:string[],pageToken?:string,signal?:AbortSignal){
  let result:Response;
  try{const fetcher=this.fetcher;result=await fetcher('/api/artist-drive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.token,project:this.project,action,path,pageToken}),signal,cache:'no-store',credentials:'omit'})}
  catch(e){if(signal?.aborted)throw e;throw new DriveError('Could not reach Record Room. Please retry.',503)}
  if(!result.ok){const body=await result.json().catch(()=>null) as {error?:string}|null;throw new DriveError(body?.error||'Google Drive could not load this item.',result.status)}
  return result;
 }
 async root(signal?:AbortSignal):Promise<DriveFile>{
  const file=await (await this.request('root',undefined,undefined,signal)).json() as DriveFile;
  this.paths.set(file.id,[file.id]);this.files.set(file.id,file);return file;
 }
 async list(id:string,pageToken?:string,signal?:AbortSignal){
  const path=this.paths.get(id),folder=this.files.get(id);
  if(!path||folder?.mimeType!==DRIVE_FOLDER||artistDriveShortcut(folder))throw new DriveError('That folder is outside the shared project.',403);
  const result=await (await this.request('list',path,pageToken,signal)).json() as {files:DriveFile[];nextPageToken?:string};
  for(const file of result.files){if(!validArtistFileId(file.id)||artistDriveShortcut(file))continue;this.paths.set(file.id,[...path,file.id]);this.files.set(file.id,file)}
  return result;
 }
 async content(id:string,signal?:AbortSignal):Promise<Blob>{
  const path=this.paths.get(id),file=this.files.get(id);
  if(!path||!file||artistDriveShortcut(file)||file.capabilities?.canDownload!==true)throw new DriveError('This item is not available for download in Artist view.',403);
  const result=await this.request('content',path,undefined,signal);
  const blob=await result.blob();
  // The route always returns an inert attachment. Only audio is given a playback MIME type.
  return file.mimeType.startsWith('audio/')?new Blob([blob],{type:file.mimeType}):blob;
 }
}
