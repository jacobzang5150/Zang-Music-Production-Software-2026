import test from 'node:test';
import assert from 'node:assert/strict';
import {folderDropJobs} from '../lib/drive-folder-drop.ts';
import {DRIVE_FOLDER, type DriveApi, type DriveFile} from '../lib/drive-files.ts';

function directory(name: string, batches: FileSystemEntry[][]) {
 return {name,isDirectory:true,createReader(){
  let index=0;
  return {readEntries(receive:(entries:FileSystemEntry[])=>void){receive(batches[index++]??[])}};
 }} as unknown as FileSystemEntry;
}
function file(name: string) {
 return {name,isFile:true,file(receive:(file:File)=>void){receive(new File(['audio'],name))}} as unknown as FileSystemEntry;
}
test('folder drops read every directory batch, preserve nested and empty folders, skip Mac sidecars, and keep loose files separate',async()=>{
 const destination:DriveFile={id:'target',name:'Target',mimeType:DRIVE_FOLDER};
 const writes:string[]=[];
 let count=0;
 const api={
  async reserveFolderId(){return 'folder-'+(++count)},
  async createFolder(parent:DriveFile,name:string,id:string){writes.push(parent.id+'/'+name);return{id,name,mimeType:DRIVE_FOLDER}},
  async upload(file:File,parent:string){writes.push(parent+'/'+file.name)},
 } as unknown as DriveApi;
 const entries=[directory('Album',[[directory('Empty',[])],[directory('Mixes',[[file('._Mix.wav'),file('Mix.wav'),file('.keep')]])]])];
 const jobs=await folderDropJobs(api,destination,entries,[new File(['data'],'._Loose.wav'),new File(['audio'],'Loose.wav')]);
 assert.deepEqual(writes,[]);
 for(const job of jobs)await job.run(()=>{},new AbortController().signal);
 assert.deepEqual(writes,['target/Album','folder-1/Empty','folder-1/Mixes','folder-3/Mix.wav','folder-3/.keep','target/Loose.wav']);
 assert.equal(jobs[3].destination.id,'folder-3');
});
