import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DriveApi,DRIVE_FOLDER,type DriveFile} from '../lib/drive-files.ts';
import {DriveFolderSetup,needsDriveFolderSetup,listClientFolders} from '../lib/drive-folders.ts';
import type {FolderReservation} from '../lib/drive-folders-schema.ts';
function fixture(initial:DriveFile[]=[],legacyIds:string[]=[]){
 const files=new Map(initial.map(f=>[f.id,f]));const reservations=new Map<string,FolderReservation>();let serial=0,creates=0;let failName='';
 for(const id of legacyIds){const file=files.get(id)!;const key=createHash('sha256').update(JSON.stringify(['account','client:'+file.name.trim().toLowerCase()])).digest('hex');reservations.set(key,{id:key,account:'account',folderId:id,name:file.name,parent:file.parents?.[0]||'root-id',mayCreate:false})}
 const fetchMock:typeof fetch=async(input,init)=>{
  const raw=String(input),body=init?.body?JSON.parse(String(init.body)):null,method=init?.method||'GET';
  if(raw==='/api/drive/folders'){
   assert.equal(new Headers(init?.headers).get('Authorization'),null);
   if(method==='GET')return Response.json([...reservations.values()]);
   const {expectedFolderId,...data}=body;const old=reservations.get(body.id);
   if(!old||expectedFolderId===old.folderId)reservations.set(body.id,data);return Response.json(reservations.get(body.id));
  }
  const u=new URL(raw);assert.equal(u.origin,'https://www.googleapis.com');
  assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer fake');
  const path=u.pathname.replace('/drive/v3/','');
  if(path==='about')return Response.json({user:{permissionId:'account'}});
  if(path==='files/root')return Response.json({id:'root-id',name:'My Drive',mimeType:DRIVE_FOLDER});
  if(path==='files/generateIds')return Response.json({ids:['generated-'+(++serial)]});
  if(path==='files'&&method==='GET'){
   const parent=u.searchParams.get('q')?.match(/'([^']+)' in parents/)?.[1];
   return Response.json({files:[...files.values()].filter(f=>!f.trashed&&(!parent||f.parents?.includes(parent)))});
  }
  if(path==='files'&&method==='POST'){
   if(body.name===failName){failName='';return Response.json({error:{message:'Temporary failure'}},{status:503})}
   if(files.has(body.id))return Response.json({error:{message:'Already created'}},{status:409});
   const file={...body,capabilities:{canAddChildren:true}};files.set(body.id,file);creates++;return Response.json(file);
  }
  if(path.startsWith('files/')&&method==='PATCH'){
   const file=files.get(path.slice(6));if(!file)return Response.json({error:{message:'Missing'}},{status:404});
   if(body.appProperties){file.appProperties={...file.appProperties,...body.appProperties};return Response.json(file)}
   assert.deepEqual(body,{});const remove=u.searchParams.get('removeParents')?.split(',')||[];
   const parents=(file.parents||[]).filter(id=>!remove.includes(id));const add=u.searchParams.get('addParents');if(add&&!parents.includes(add))parents.push(add);
   const moved={...file,parents};files.set(file.id,moved);return Response.json(moved);
  }
  if(path.startsWith('files/')){const file=files.get(path.slice(6));return file?Response.json(file):Response.json({error:{message:'Missing'}},{status:404})}
  throw new Error('Unexpected request '+raw);
 };
 return {files,reservations,fetchMock,get creates(){return creates},failOnce(name:string){failName=name}};
}
async function manager(){const m=new DriveFolderSetup(new DriveApi('fake'));await m.initialize();return m}
test('concurrent sessions reserve the same IDs and create only one client/project tree',async()=>{
 const real=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{const [a,b]=await Promise.all([manager(),manager()]);const p={id:'project',client:'Artist',name:'Album'};const [x,y]=await Promise.all([a.project(p),b.project(p)]);assert.equal(x.file.id,y.file.id);assert.equal(f.creates,6);assert.equal(f.reservations.size,6)}finally{globalThis.fetch=real}
});
test('existing client folders are reused case-insensitively; projects stay separated under that client',async()=>{
 const real=globalThis.fetch,f=fixture([{id:'client',name:'ARTIST',mimeType:DRIVE_FOLDER,parents:['existing-studio']}],['client']);globalThis.fetch=f.fetchMock;
 try{const m=await manager();const a=await m.project({id:'a',client:' Artist ',name:'First'});const b=await m.project({id:'b',client:'artist',name:'Second'});assert.deepEqual(a.file.parents,['client']);assert.deepEqual(b.file.parents,['client']);assert.notEqual(a.file.id,b.file.id);assert.equal(f.creates,9);assert.equal(f.files.get('client')?.name,'ARTIST');for(const parent of [a.file.id,b.file.id])assert.deepEqual([...f.files.values()].filter(f=>f.parents?.includes(parent)).map(f=>f.name).sort(),['EDITS','MASTERS','MIXES'])}finally{globalThis.fetch=real}
});
test('partial setup resumes with the reserved IDs, without duplicate folders or touching existing files',async()=>{
 const real=globalThis.fetch,f=fixture([{id:'client',name:'Artist',mimeType:DRIVE_FOLDER,parents:['root-id']},{id:'album',name:'Album',mimeType:DRIVE_FOLDER,parents:['client']},{id:'mix',name:'Original.wav',mimeType:'audio/wav',parents:['album']}],['client']);globalThis.fetch=f.fetchMock;
 try{const p={id:'a',client:'Artist',name:'Album'};f.failOnce('MIXES');await assert.rejects((await manager()).project(p),/Temporary/);const mixReservation=[...f.reservations.values()].find(r=>r.name==='MIXES')!;await (await manager()).project(p);assert(f.files.has(mixReservation.folderId));assert.equal(f.creates,4);assert(f.files.has('mix'));assert.equal(f.files.size,7)}finally{globalThis.fetch=real}
});
test('a trashed folder is reported instead of making a replacement duplicate',async()=>{
 const real=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{const p={id:'a',client:'Artist',name:'Album'};const result=await (await manager()).project(p);f.files.get(result.file.id)!.trashed=true;await assert.rejects((await manager()).project(p),/Drive Trash/);assert.equal(f.creates,6)}finally{globalThis.fetch=real}
});

test('saved links skip setup after reconnect even when folders have been deleted or projects renamed',async()=>{
 const real=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{
  const p={id:'a',client:'Artist',name:'Album'};const result=await (await manager()).project(p);
  const saved={...p,deliverablesUrl:'https://drive.google.com/drive/folders/'+result.file.id};
  const edits=[...f.files.values()].find(file=>file.name==='EDITS')!;f.files.delete(edits.id);
  let requests=0;globalThis.fetch=async()=>{requests++;throw new Error('Completed projects must not query Drive during reconnect')};
  const restored=JSON.parse(JSON.stringify(saved));
  assert.deepEqual([restored,{...restored,name:'Renamed album'}].filter(needsDriveFolderSetup),[]);
  f.files.delete(result.file.id);assert.equal(needsDriveFolderSetup(restored),false);
  assert.equal(needsDriveFolderSetup({...p,deliverablesUrl:''}),true);
  assert.equal(requests,0);assert.equal(f.creates,6);assert(!f.files.has(edits.id));
 }finally{globalThis.fetch=real}
});
test('sharing is a one-time migration per saved link, independent from folder creation',async()=>{
 const {needsDriveLinkSharing}=await import('../lib/drive-folders.ts');
 const url='https://drive.google.com/drive/folders/folder';
 assert(needsDriveLinkSharing({deliverablesUrl:url}));
 assert(!needsDriveFolderSetup({deliverablesUrl:url}));
 const saved=JSON.parse(JSON.stringify({deliverablesUrl:url,driveSharingProcessedUrl:url}));
 assert(!needsDriveLinkSharing(saved));assert(!needsDriveFolderSetup(saved));
 assert(needsDriveLinkSharing({...saved,deliverablesUrl:url+'-changed'}));
 assert(!needsDriveLinkSharing({deliverablesUrl:'https://example.com/folder'}));
});

test('client reassignment moves the same project folder with its files and reuses the destination client',async()=>{
 const real=globalThis.fetch,f=fixture([{id:'old',name:'Old Artist',mimeType:DRIVE_FOLDER},{id:'new',name:'New Artist',mimeType:DRIVE_FOLDER},{id:'album',name:'Keep This Title',mimeType:DRIVE_FOLDER,parents:['old']},{id:'mix',name:'Mix.wav',mimeType:'audio/wav',parents:['album']}],['new']);globalThis.fetch=f.fetchMock;
 try{const m=await manager();const moved=await m.moveProjectToClient('album','New Artist');assert.equal(moved?.project.id,'album');assert.equal(moved?.project.name,'Keep This Title');assert.deepEqual(moved?.project.parents,['new']);assert.deepEqual(f.files.get('mix')?.parents,['album']);assert.equal(f.files.get('old')?.name,'Old Artist');assert.equal(f.creates,1);await (await manager()).moveProjectToClient('album','New Artist');assert.equal(f.creates,1)}finally{globalThis.fetch=real}
});
test('moving to a new client creates only its folder, without rebuilding deleted project subfolders',async()=>{
 const real=globalThis.fetch,f=fixture([{id:'old',name:'Old Artist',mimeType:DRIVE_FOLDER},{id:'album',name:'Album',mimeType:DRIVE_FOLDER,parents:['old']},{id:'master',name:'Master.wav',mimeType:'audio/wav',parents:['album']}]);globalThis.fetch=f.fetchMock;
 try{const result=await (await manager()).moveProjectToClient('album','New Artist');assert.equal(result?.parent.name,'New Artist');assert.equal(f.creates,2);assert.deepEqual(f.files.get('master')?.parents,['album']);assert(![...f.files.values()].some(f=>f.name==='EDITS'));f.files.get('album')!.trashed=true;assert.equal(await (await manager()).moveProjectToClient('album','Another Artist'),null);assert.equal(f.creates,2);f.files.delete('album');await assert.rejects((await manager()).moveProjectToClient('album','Another Artist'));assert.equal(f.creates,2)}finally{globalThis.fetch=real}
});
test('workspace directory only returns registered live client folders with their current names',async()=>{
 const real=globalThis.fetch,f=fixture([{id:'private',name:'Personal',mimeType:DRIVE_FOLDER},{id:'notes',name:'Notes',mimeType:'text/plain'}]);globalThis.fetch=f.fetchMock;
 try{
  const m=await manager();
  const a=await m.project({id:'a',client:'Artist',name:'Album'});
  await m.project({id:'b',client:'Artist',name:'Another album'});
  const b=await m.project({id:'c',client:'Former client',name:'Older album'});
  f.files.delete(b.file.parents![0]);f.files.get(a.file.parents![0])!.name='New artist name';
  const count=f.creates;
  const files=await listClientFolders(m.api,new AbortController().signal);
  assert.deepEqual(files.map(x=>x.name),['New artist name']);assert.equal(f.creates,count);
 }finally{globalThis.fetch=real}
});
test('migration preserves registered client IDs, skips trash and leaves other root folders alone',async()=>{
 const real=globalThis.fetch,f=fixture(['artist','personal','trashed'].map(id=>({id,name:id,parents:['root-id'],mimeType:DRIVE_FOLDER,trashed:id==='trashed'})),['artist','trashed']);globalThis.fetch=f.fetchMock;
 try{await (await manager()).organize();const master=[...f.files.values()].find(f=>f.name==='Record Room')!;
 assert.deepEqual(f.files.get('artist')?.parents,[master.id]);for(const id of ['personal','trashed'])assert.deepEqual(f.files.get(id)?.parents,['root-id']);
 await (await manager()).organize();const created=await (await manager()).project({id:'new',client:'New artist',name:'First song'});assert.deepEqual(f.files.get(created.file.parents![0])?.parents,[master.id]);
 assert.equal([...f.files.values()].filter(f=>f.name==='Record Room').length,1)
 }finally{globalThis.fetch=real}
});


test('enabling setup adopts the exact existing workspace, client, project and subfolders without touching files',async()=>{
 const initial:DriveFile[]=[
  {id:'workspace',name:'Record Room',mimeType:DRIVE_FOLDER,parents:['root-id']},
  {id:'client',name:'Artist',mimeType:DRIVE_FOLDER,parents:['root-id']},
  {id:'album',name:'Album',mimeType:DRIVE_FOLDER,parents:['client']},
  ...['EDITS','MIXES','MASTERS'].map(name=>({id:name,name,mimeType:DRIVE_FOLDER,parents:['album']})),
  {id:'audio',name:'Original.wav',mimeType:'audio/wav',parents:['MIXES']},
 ];
 const real=globalThis.fetch,f=fixture(initial);globalThis.fetch=f.fetchMock;
 try{
  const p={id:'a',client:'Artist',name:'Album'};
  assert.equal((await (await manager()).project(p)).file.id,'album');
  assert.equal((await (await manager()).project(p)).file.id,'album');
  assert.equal(f.creates,0);assert.deepEqual(f.files.get('client')?.parents,['workspace']);
  assert.deepEqual(f.files.get('audio'),initial.find(f=>f.id==='audio'));
 }finally{globalThis.fetch=real}
});
test('similar names, same-name files and same-name folders elsewhere do not suppress creation',async()=>{
 const real=globalThis.fetch,f=fixture([
  {id:'workspace',name:'Record Room',mimeType:DRIVE_FOLDER,parents:['root-id']},
  {id:'client',name:'Artist',mimeType:DRIVE_FOLDER,parents:['workspace']},
  {id:'case',name:'album',mimeType:DRIVE_FOLDER,parents:['client']},
  {id:'space',name:'Album ',mimeType:DRIVE_FOLDER,parents:['client']},
  {id:'file',name:'Album',mimeType:'text/plain',parents:['client']},
  {id:'elsewhere',name:'Album',mimeType:DRIVE_FOLDER,parents:['other-client']},
 ]);globalThis.fetch=f.fetchMock;
 try{
  const result=await (await manager()).project({id:'a',client:'Artist',name:'Album'});
  assert.equal(result.file.name,'Album');assert.deepEqual(result.file.parents,['client']);
  assert(!['case','space','file','elsewhere'].includes(result.file.id));assert.equal(f.creates,4);
 }finally{globalThis.fetch=real}
});

test('completed projects skip automatic setup and sharing even with no processed link',async()=>{
 const {shouldSyncDrive,needsDriveLinkSharing}=await import('../lib/drive-folders.ts');
 const done={deliveredAt:'2026-12-12',paymentReceivedAt:'2026-12-13'};
 assert(!shouldSyncDrive(done));
 assert(!needsDriveFolderSetup(done));
 assert(!needsDriveLinkSharing({...done,deliverablesUrl:'https://drive.google.com/drive/folders/album'}));
 assert(shouldSyncDrive({...done,paymentReceivedAt:null}));
});
test('removed folders stay removed across reconnects and access errors remain visible',async()=>{
 const real=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 const {missingDriveFolder}=await import('../lib/drive-folders.ts');
 const {DriveError}=await import('../lib/drive-files.ts');
 try{
  const p={id:'a',client:'Artist',name:'Album'};
  const result=await (await manager()).project(p);
  const count=f.creates;
  const child=[...f.files.values()].find(file=>file.name==='EDITS')!;
  f.files.delete(child.id);
  await (await manager()).project(p);
  assert(!f.files.has(child.id));
  const folder=f.files.get(result.file.id)!;
  folder.trashed=true;
  await assert.rejects((await manager()).project(p),missingDriveFolder);
  f.files.delete(result.file.id);
  await assert.rejects((await manager()).project(p),missingDriveFolder);
  assert.equal(f.creates,count);
  for(const code of [401,403,429,503])assert(!missingDriveFolder(new DriveError('error',code)));
 }finally{globalThis.fetch=real}
});

test('a returning client gets a fresh directory for a new project after their previous folder was removed',async()=>{
 const real=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{
  const m=await manager(),old=await m.project({id:'old',client:'Artist',name:'Old song'});
  const oldClient=old.file.parents![0],oldProject=old.file.id;
  f.files.delete(oldClient);f.files.delete(oldProject);
  const [a,b]=await Promise.all([manager(),manager()]);
  const p={id:'new',client:'Artist',name:'New song'};
  const [first,second]=await Promise.all([a.project(p),b.project(p)]);
  assert.equal(first.file.id,second.file.id);assert.notEqual(first.file.parents![0],oldClient);
  assert(!f.files.has(oldClient));assert(!f.files.has(oldProject));
  assert.equal([...f.files.values()].filter(file=>file.name==='Artist'&&!file.trashed).length,1);
  assert.equal([...f.files.values()].filter(file=>file.name==='New song').length,1);
  assert.equal(f.creates,11);
 }finally{globalThis.fetch=real}
});
test('a stale trashed client reservation adopts an exactly named existing folder even in the same session',async()=>{
 const real=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{
  const m=await manager(),old=await m.project({id:'old',client:'Artist',name:'Old song'});
  const oldClient=f.files.get(old.file.parents![0])!;oldClient.trashed=true;
  f.files.set('replacement',{id:'replacement',name:'Artist',mimeType:DRIVE_FOLDER,parents:oldClient.parents});
  const fresh=await m.project({id:'new',client:'Artist',name:'New song'});
  assert.deepEqual(fresh.file.parents,['replacement']);assert(oldClient.trashed);assert.equal(f.creates,10);
  assert.equal([...f.reservations.values()].find(r=>r.name==='Artist')?.folderId,'replacement');
 }finally{globalThis.fetch=real}
});
test('pending IDs survive a browser interruption without a duplicate reservation',async()=>{
 const real=globalThis.fetch,f=fixture();globalThis.fetch=f.fetchMock;
 try{
  f.failOnce('Artist');const p={id:'new',client:'Artist',name:'New song'};
  await assert.rejects((await manager()).project(p),/Temporary/);
  const reservation=[...f.reservations.values()].find(r=>r.name==='Artist')!;
  assert.equal(reservation.pending,true);
  const fresh=await (await manager()).project(p);
  assert.deepEqual(fresh.file.parents,[reservation.folderId]);
  assert.equal([...f.reservations.values()].find(r=>r.name==='Artist')?.pending,false);
  assert.equal(f.creates,6);
 }finally{globalThis.fetch=real}
});
