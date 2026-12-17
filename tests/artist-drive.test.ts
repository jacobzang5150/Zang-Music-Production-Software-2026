import test from 'node:test';
import assert from 'node:assert/strict';
import {ArtistDriveApi,artistDrivePreview,type ArtistDriveRequest} from '../lib/artist-drive.ts';
import {PublicArtistDrive,artistDriveRequestSchema} from '../lib/artist-drive-access.ts';
import {DRIVE_FOLDER,DriveError} from '../lib/drive-files.ts';
const publicPermission=[{type:'anyone',role:'reader'}];
const id='a'.repeat(64),project='studio-project';
const folder={id:'root-folder',name:'Project',mimeType:DRIVE_FOLDER,resourceKey:'root-key',permissions:publicPermission};
const sub={id:'sub-folder',name:'Mixes',mimeType:DRIVE_FOLDER,parents:[folder.id],permissions:publicPermission};
const audio={id:'audio-file',name:'Mix.wav',mimeType:'audio/wav',parents:[sub.id],size:'128',permissions:publicPermission,capabilities:{canDownload:true},copyRequiresWriterPermission:false};
const blocked={...audio,id:'blocked-file',name:'No download.wav',parents:[folder.id],copyRequiresWriterPermission:true};
const privateFile={...audio,id:'private-file',parents:[folder.id],permissions:[{type:'user',role:'owner'}]};
const moved={...audio,id:'moved-file',parents:['other-project']};
const shortcut={...sub,id:'shortcut-file',mimeType:'application/vnd.google-apps.shortcut',shortcutDetails:{targetId:'private-folder',targetMimeType:DRIVE_FOLDER}};
const input=(action:ArtistDriveRequest['action'],path?:string[],pageToken?:string):ArtistDriveRequest=>({token:id,project,action,path,pageToken});
function fixture(){
 const calls:{url:URL;method?:string;token:string|null}[]=[];
 const all=[folder,sub,audio,blocked,privateFile,moved,shortcut];
 const fetcher:typeof fetch=async(value,init={})=>{
  const url=new URL(String(value));calls.push({url,method:init.method,token:new Headers(init.headers).get('Authorization')});
  if(url.pathname.endsWith('/files')){
   const q=url.searchParams.get('q');
   if(q?.includes("'root-folder'"))return Response.json({files:[sub,shortcut,blocked,privateFile,moved],nextPageToken:'more'});
   if(q?.includes("'sub-folder'"))return Response.json({files:[audio]});
  }
  const file=all.find(f=>url.pathname.endsWith('/'+f.id));
  if(file&&url.searchParams.get('alt')==='media')return new Response('audio-content',{headers:{'Content-Type':'audio/wav','Set-Cookie':'secret=secret'}});
  if(file)return Response.json(file);
  return Response.json({}, {status:404});
 };
 return {api:new PublicArtistDrive('https://drive.google.com/drive/folders/root-folder?resourcekey=root-key','server-owner-token',fetcher),calls};
}
test('anonymous share browser only sees public descendants, never ownership, private metadata or shortcuts',async()=>{
 const {api,calls}=fixture();
 const root=await (await api.execute(input('root'))).json() as typeof folder & {parents?:string[]};
 assert.equal(root.id,folder.id);assert.equal(root.permissions,undefined);assert.equal(root.parents,undefined);
 const listing=await (await api.execute(input('list',[folder.id]))).json() as {files:{id:string;capabilities:{canDownload:boolean}}[];nextPageToken?:string};
 assert.deepEqual(listing.files.map((f:{id:string})=>f.id),[sub.id,blocked.id]);
 assert.equal(listing.nextPageToken,'more');assert.equal(listing.files[1].capabilities.canDownload,false);
 assert.equal((await (await api.execute(input('list',[folder.id,sub.id]))).json() as {files:{id:string}[]}).files[0].id,audio.id);
 const content=await api.execute(input('content',[folder.id,sub.id,audio.id]));
 assert.equal(await content.text(),'audio-content');assert.equal(content.headers.get('content-type'),'application/octet-stream');assert.equal(content.headers.get('set-cookie'),null);
 for(const c of calls){assert.equal(c.url.origin,'https://www.googleapis.com');assert.equal(c.method,'GET');assert.equal(c.token,'Bearer server-owner-token')}
});
test('all requests recheck root, public access, parent chain, shortcuts, and download permissions',async()=>{
 const {api,calls}=fixture();
 for(const path of [[sub.id],[folder.id,privateFile.id],[folder.id,moved.id],[folder.id,shortcut.id],[folder.id,blocked.id],[folder.id,folder.id],[folder.id,audio.id]]){
  await assert.rejects(()=>api.execute(input('content',path)),(e:unknown)=>e instanceof DriveError&&e.status===403);
 }
 assert(!calls.some(c=>c.url.searchParams.get('alt')==='media'));
 const denied=new PublicArtistDrive('https://drive.google.com/drive/folders/root-folder','server-token',async()=>Response.json({...folder,permissions:[]}));
 await assert.rejects(()=>denied.execute(input('root')),(e:unknown)=>e instanceof DriveError&&e.status===403);
});
test('invalid or cross-project requests cannot select an arbitrary URL or root',()=>{
 assert.equal(artistDriveRequestSchema.safeParse(input('list',[folder.id])).success,true);
 for(const bad of [{...input('root'),url:'https://other.example'},input('list',['root']),input('list',['foo/bar']),input('content',[folder.id],'page'),input('list'),{...input('root'),token:'wrong'}])assert.equal(artistDriveRequestSchema.safeParse(bad).success,false);
 assert.throws(()=>new PublicArtistDrive('https://evil.example/folders/test','token'));
});
test('browser uses same-origin share API without a Google credential or sign-in',async()=>{
 const calls:ArtistDriveRequest[]=[];
 const client=new ArtistDriveApi(id,project,async(url,init)=>{
  assert.equal(url,'/api/artist-drive');assert.equal(init?.credentials,'omit');assert.equal(new Headers(init?.headers).get('Authorization'),null);
  const body=JSON.parse(String(init?.body)) as ArtistDriveRequest;calls.push(body);
  if(body.action==='root')return Response.json(folder);
  if(body.action==='list')return Response.json({files:[sub]});
  return new Response('test');
 });
 await client.root();await client.list(folder.id);
 await assert.rejects(()=>client.list('other-project'));
 assert.deepEqual(calls[1].path,[folder.id]);assert.equal(calls[1].token,id);
 assert.equal(artistDrivePreview(audio),'https://drive.google.com/file/d/audio-file/preview');
});

test('the existing link-sharing setting authorizes ordinary descendants without extra Google approvals',async()=>{
 const linked={...folder,permissions:[]};
 const inherited={...audio,parents:[folder.id],permissions:[]};
 const limited={...sub,id:'limited-folder',inheritedPermissionsDisabled:true,permissions:[{type:'anyone',role:'reader',view:'metadata'}]};
 const hidden={...audio,id:'limited-audio',parents:[limited.id],permissions:[]};
 const unrelated={...audio,id:'outside',parents:['different-project'],permissions:[]};
 const files=[linked,inherited,limited,hidden,unrelated];
 const fetcher:typeof fetch=async(url,init)=>{
  assert.equal(init?.method,'GET');
  const path=new URL(String(url)).pathname;
  if(path.endsWith('/files'))return Response.json({files:[inherited,limited,unrelated]});
  const item=files.find(x=>path.endsWith('/'+x.id));
  if(item&&new URL(String(url)).searchParams.get('alt')==='media')return new Response('music');
  return item?Response.json(item):Response.json({}, {status:404});
 };
 const drive=new PublicArtistDrive('https://drive.google.com/drive/folders/root-folder','owner-token',fetcher,true);
 assert.equal((await (await drive.execute(input('root'))).json() as {id:string}).id,folder.id);
 const listing=await (await drive.execute(input('list',[folder.id]))).json() as {files:{id:string}[]};
 assert.deepEqual(listing.files.map(x=>x.id),[audio.id]);
 assert.equal(await (await drive.execute(input('content',[folder.id,audio.id]))).text(),'music');
 await assert.rejects(()=>drive.execute(input('content',[folder.id,limited.id,hidden.id])),(e:unknown)=>e instanceof DriveError&&e.status===403);
 await assert.rejects(()=>drive.execute(input('content',[folder.id,unrelated.id])),(e:unknown)=>e instanceof DriveError&&e.status===403);
 // Turning the setting off leaves actual Google link permissions authoritative.
 const locked=new PublicArtistDrive('https://drive.google.com/drive/folders/root-folder','owner-token',fetcher,false);
 await assert.rejects(()=>locked.execute(input('root')),(e:unknown)=>e instanceof DriveError&&e.status===403);
});

test('browser calls the native fetch function without rebinding its receiver',async()=>{
 // Native browser fetch rejects a receiver other than Window/undefined.
 const nativeLike=async function(this:unknown,url:RequestInfo|URL,init?:RequestInit){
  assert.equal(this,undefined);
  assert.equal(url,'/api/artist-drive');
  assert.equal(init?.method,'POST');
  return Response.json(folder);
 };
 const client=new ArtistDriveApi(id,project,nativeLike);
 assert.equal((await client.root()).id,folder.id);
});
