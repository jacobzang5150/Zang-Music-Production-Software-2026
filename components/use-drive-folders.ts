'use client';
import {useEffect,useRef,useState} from 'react';
import {shareProjectClientFolder} from '@/lib/drive-client-sharing';
import {DriveApi,DriveError,parseDriveLink} from '@/lib/drive-files';
import {DriveFolderSetup,missingDriveFolder,shouldSyncDrive,folderRequest,needsDriveFolderSetup,needsDriveLinkSharing} from '@/lib/drive-folders';
import {currentDriveToken,forgetDriveToken,keepDriveConnected,restoreDriveConnection} from '@/lib/google-drive-browser';
import type {Project} from '@/lib/projects';
type SavedProject=Project&{revision:number};
const signature=(p:SavedProject)=>JSON.stringify([p.id,p.client,p.name,!!p.driveClientPending,p.deliverablesUrl||'',p.driveSharingProcessedUrl||'']);
const needsWork=(p:SavedProject,share:boolean)=>shouldSyncDrive(p)&&(needsDriveFolderSetup(p)||(share&&!!parseDriveLink(p.deliverablesUrl||'')));
export function useDriveFolders(projects:SavedProject[],paused:boolean,onSaved:(p:SavedProject)=>void,folderNames:string[],share:boolean){
 const [token,setToken]=useState<string|null>(null),[running,setRunning]=useState(false),[errors,setErrors]=useState<{key?:string;message:string}[]>([]),[epoch,setEpoch]=useState(0);
 const state=useRef({projects,paused,onSaved,share});state.current={projects,paused,onSaved,share};
 const working=useRef(false),alive=useRef(true),completed=useRef(new Set<string>()),failed=useRef(new Set<string>()),setup=useRef<DriveFolderSetup|null>(null),sharedClients=useRef(new Set<string>());
 useEffect(()=>{setup.current=null;completed.current.clear();failed.current.clear();setEpoch(n=>n+1)},[folderNames,share]);
 useEffect(()=>{alive.current=true;const auth=()=>{setToken(currentDriveToken());completed.current.clear();failed.current.clear();setup.current=null;sharedClients.current.clear();setErrors([])};auth();window.addEventListener('session-drive-auth',auth);const stop=keepDriveConnected();return()=>{stop();alive.current=false;window.removeEventListener('session-drive-auth',auth)}},[]);
 const active=projects.some(shouldSyncDrive);
 useEffect(()=>{if(!token||!active)return;let live=true;const manager=new DriveFolderSetup(new DriveApi(token));void manager.initialize().then(()=>{if(live)return manager.organize()}).catch(e=>{if(live&&!missingDriveFolder(e))setErrors(prev=>[...prev,{message:(e as Error).message}])});return()=>{live=false}},[token,active]);
 useEffect(()=>{
  if(!token||paused||working.current)return;
  const pending=projects.some(p=>needsWork(p,state.current.share)&&!completed.current.has(signature(p))&&!failed.current.has(signature(p)));if(!pending)return;
  working.current=true;setRunning(true);
  void(async()=>{
   try{
    while(alive.current&&currentDriveToken()===token&&!state.current.paused){
     const project=state.current.projects.find(p=>needsWork(p,state.current.share)&&!completed.current.has(signature(p))&&!failed.current.has(signature(p)));if(!project)break;
     const before=signature(project);
     try{
      let saved=project;
      if(needsDriveFolderSetup(project)){
       if(!setup.current){const manager=new DriveFolderSetup(new DriveApi(token),folderNames);await manager.initialize();if(currentDriveToken()!==token)break;setup.current=manager}
       const folder=await setup.current.project(project);
       if(!alive.current||currentDriveToken()!==token||state.current.paused)break;
       saved=await folderRequest<SavedProject>('PATCH',{projectId:project.id,reservationId:folder.reservation.id,expectedUrl:project.deliverablesUrl||''});
       // Persist the link before sharing. A sharing failure must never trigger folder setup again.
       state.current.onSaved(saved);
      }
      if(state.current.share&&needsDriveLinkSharing(saved)){
       if(!await new DriveApi(token).shareFolderByLink(saved.deliverablesUrl!)){completed.current.add(before);completed.current.add(signature(saved));continue}
       if(!alive.current||currentDriveToken()!==token||state.current.paused)break;
       const response=await fetch('/api/projects',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:saved.id,url:saved.deliverablesUrl})});
       const result=await response.json() as SavedProject&{error?:string};if(!response.ok)throw new Error(result.error||'Could not save the link-sharing status.');saved=result;state.current.onSaved(saved);
      }
      if(state.current.share)await shareProjectClientFolder(new DriveApi(token),saved,sharedClients.current);
      if(!alive.current||currentDriveToken()!==token||state.current.paused)break;
      completed.current.add(before);completed.current.add(signature(saved));
      setErrors(prev=>prev.filter(error=>error.key!==before));
     }catch(e){
      if(e instanceof DriveError&&e.status===401){forgetDriveToken();void restoreDriveConnection();break}
      if(missingDriveFolder(e)&&!needsDriveFolderSetup(project)){completed.current.add(before);continue}
      setup.current=null;
      failed.current.add(before);setErrors(prev=>[...prev.filter(error=>error.key!==before),{key:before,message:`${project.client} / ${project.name}: ${(e as Error).message}`}]);
     }
    }
   }catch(e){if(e instanceof DriveError&&e.status===401)forgetDriveToken();else{for(const p of state.current.projects)failed.current.add(signature(p));setErrors([{message:(e as Error).message}])}}
   finally{working.current=false;if(alive.current){setRunning(false);setEpoch(n=>n+1)}}
  })();
 },[token,projects,paused,epoch]);
 // Retry unlinked projects in the background, without retrying deliberately removed linked folders.
 useEffect(()=>{
  if(!token||paused)return;
  const timer=window.setInterval(()=>{
   if(working.current)return;
   let retry=false;
   for(const p of state.current.projects)if(needsDriveFolderSetup(p)&&failed.current.delete(signature(p)))retry=true;
   if(retry){setup.current=null;setEpoch(n=>n+1)}
  },30000);
  return()=>window.clearInterval(timer);
 },[token,paused]);
 function retry(){failed.current.clear();setup.current=null;sharedClients.current.clear();setErrors([]);setEpoch(n=>n+1)}
 const visible=errors.filter(({key})=>!key||projects.some(p=>shouldSyncDrive(p)&&signature(p)===key)).map(e=>e.message);
 return {connected:!!token,running,errors:visible,retry};
}
