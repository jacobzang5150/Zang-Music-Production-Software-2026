import test from 'node:test';
import assert from 'node:assert/strict';
import {ArtistDriveApi,artistDrivePreview,artistDriveShortcut} from '../lib/artist-drive.ts';
import {DRIVE_FOLDER,DriveError} from '../lib/drive-files.ts';

const folder={id:'root-folder',name:'Project',mimeType:DRIVE_FOLDER,resourceKey:'root-key'};
const sub={id:'sub-folder',name:'Mixes',mimeType:DRIVE_FOLDER,resourceKey:'sub-key'};
const audio={id:'audio-file',name:'Mix.wav',mimeType:'audio/wav',resourceKey:'audio-key',capabilities:{canDownload:true}};
const blocked={id:'blocked-file',name:'No download.wav',mimeType:'audio/wav',capabilities:{canDownload:false}};
const shortcut={id:'shortcut-file',name:'Other folder',mimeType:'application/vnd.google-apps.shortcut',shortcutDetails:{targetId:'private-folder',targetMimeType:DRIVE_FOLDER}};
function fixture(token?:string){
 const calls:{url:URL;init:RequestInit;headers:Headers}[]=[];
 const fetcher:typeof fetch=async(input,init={})=>{
  const url=new URL(String(input));calls.push({url,init,headers:new Headers(init.headers)});
  if(url.pathname.endsWith('/root-folder'))return Response.json(folder);
  if(url.pathname.endsWith('/files')){
   const q=url.searchParams.get('q');
   if(q?.includes("'root-folder'"))return Response.json({files:[sub,shortcut,blocked],nextPageToken:'more'});
   if(q?.includes("'sub-folder'"))return Response.json({files:[audio]});
  }
  if(url.pathname.endsWith('/audio-file'))return new Response('audio-content',{headers:{'Content-Type':'audio/wav'}});
  return Response.json({}, {status:404});
 };
 return {api:new ArtistDriveApi('https://drive.google.com/drive/folders/root-folder?resourcekey=root-key','public-browser-key',token,fetcher),calls};
}

test('artist Drive begins at the linked project and lists known folders, never parents or shortcut targets',async()=>{
 const {api,calls}=fixture();
 await assert.rejects(()=>api.list('private-folder'),(e:unknown)=>e instanceof DriveError&&e.status===403);
 assert.equal((await api.root()).id,folder.id);
 const listing=await api.list(folder.id);
 assert.equal(listing.nextPageToken,'more');
 assert.equal(listing.files.length,3);
 assert.equal(artistDriveShortcut(shortcut),true);
 await assert.rejects(()=>api.list(shortcut.id));
 await assert.rejects(()=>api.list('private-folder'));
 await assert.rejects(()=>api.content('private-file'));
 await assert.rejects(()=>api.content(blocked.id));
 const subList=await api.list(sub.id);
 assert.equal(subList.files[0].name,'Mix.wav');
 assert.equal(await (await api.content(audio.id)).text(),'audio-content');
 assert.equal(calls.length,4);
 for(const call of calls){
  assert.equal(call.url.origin,'https://www.googleapis.com');
  assert.equal(call.init.method,'GET');
  assert.equal(call.init.credentials,'omit');
  assert.equal(call.init.referrerPolicy,'origin');
  assert.equal(call.url.searchParams.get('key'),'public-browser-key');
  assert.equal(call.headers.get('Authorization'),null);
  assert(!call.url.href.includes('private-folder'));
 }
 assert.equal(calls[2].headers.get('X-Goog-Drive-Resource-Keys'),'root-folder/root-key,sub-folder/sub-key');
 assert.equal(calls[3].headers.get('X-Goog-Drive-Resource-Keys'),'root-folder/root-key,audio-file/audio-key');
 assert.equal(artistDrivePreview(audio),'https://drive.google.com/file/d/audio-file/preview?resourcekey=audio-key');
});
test('restricted folders can use only the artist own read-only token with the same GET-only scope',async()=>{
 const {api,calls}=fixture('artist-own-token');
 await api.root();
 await api.list(folder.id);
 assert.equal(calls[0].headers.get('Authorization'),'Bearer artist-own-token');
 assert.equal(calls[0].url.searchParams.has('key'),false);
 assert.equal(calls[0].init.method,'GET');
});
test('Google permissions errors remain errors and invalid links cannot create a Drive client',async()=>{
 const fetcher:typeof fetch=async()=>Response.json({error:{message:'private server detail'}},{status:403});
 const api=new ArtistDriveApi('https://drive.google.com/drive/folders/test','key',undefined,fetcher);
 await assert.rejects(()=>api.root(),(e:unknown)=>e instanceof DriveError&&e.status===403&&!e.message.includes('private server detail'));
 assert.throws(()=>new ArtistDriveApi('https://evil.example/folders/test','key'));
 assert.throws(()=>new ArtistDriveApi('https://drive.google.com/drive/folders/root','key'));
});
