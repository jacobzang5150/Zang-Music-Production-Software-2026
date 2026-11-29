'use client';
import {useEffect,useRef,useState} from 'react';
import {shareProjectClientFolder} from '@/lib/drive-client-sharing';
import {DriveApi,DriveError} from '@/lib/drive-files';
import {DriveFolderSetup,folderRequest,needsDriveFolderSetup,needsDriveLinkSharing} from '@/lib/drive-folders';
import {currentDriveToken,forgetDriveToken,keepDriveConnected,restoreDriveConnection} from '@/lib/google-drive-browser';
import type {Project} from '@/lib/projects';
type SavedProject=Project&{revision:number};
const signature=(p:SavedProject)=>JSON.stringify([p.id,p.client,p.name,!!p.driveClientPending,p.deliverablesUrl||'',p.driveSharingProcessedUrl||'']);
const needsWork=(p:SavedProject)=>needsDriveFolderSetup(p)||needsDriveLinkSharing(p)||!!p.deliverablesUrl;
export function useDriveFolders(projects:SavedProject[],paused:boolean,onSaved:(p:SavedProject)=>void,folderNames:string[],share:boolean){
 const [token,setToken]=useState<string|null>(null),[running,setRunning]=useState(false),[message,setMessage]=useState(''),[errors,setErrors]=useState<string[]>([]),[epoch,setEpoch]=useState(0);
 const state=useRef({projects,paused,onSaved});state.current={projects,paused,onSaved};
 const working=useRef(false),alive=useRef(true),completed=useRef(new Set<string>()),failed=useRef(new Set<string>()),setup=useRef<DriveFolderSetup|null>(null),sharedClients=useRef(new Set<string>());
 useEffect(()=>{setup.current=null;completed.current.clear();failed.current.clear();setEpoch(n=>n+1)},[folderNames,share]);
 useEffect(()=>{alive.current=true;const auth=()=>{setToken(currentDriveToken());completed.current.clear();failed.current.clear();setup.current=null;sharedClients.current.clear();setErrors([])};auth();window.addEventListener('session-drive-auth',auth);const stop=keepDriveConnected();return()=>{stop();alive.current=false;window.removeEventListener('session-drive-auth',auth)}},[]);
 useEffect(()=>{if(!token)return;let live=true;const manager=new DriveFolderSetup(new DriveApi(token));void manager.initialize().then(()=>{if(live)return manager.organize()}).catch(e=>{if(live)setErrors(prev=>[...prev,(e as Error).message])});return()=>{live=false}},[token]);
 useEffect(()=>{
  if(!token||paused||working.current)return;
  const pending=projects.some(p=>needsWork(p)&&!completed.current.has(signature(p))&&!failed.current.has(signature(p)));if(!pending)return;
  working.current=true;setRunning(true);
  void(async()=>{
   try{
    while(alive.current&&currentDriveToken()===token&&!state.current.paused){
     const project=state.current.projects.find(p=>needsWork(p)&&!completed.current.has(signature(p))&&!failed.current.has(signature(p)));if(!project)break;
     const before=signature(project);setMessage(`${needsDriveFolderSetup(project)?'Creating Drive folders':'Enabling link sharing'} · ${project.client} / ${project.name}`);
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
      if(share&&needsDriveLinkSharing(saved)){
       await new DriveApi(token).shareFolderByLink(saved.deliverablesUrl!);
       if(!alive.current||currentDriveToken()!==token||state.current.paused)break;
       const response=await fetch('/api/projects',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:saved.id,url:saved.deliverablesUrl})});
       const result=await response.json() as SavedProject&{error?:string};if(!response.ok)throw new Error(result.error||'Could not save the link-sharing status.');saved=result;
      }
      if(share)await shareProjectClientFolder(new DriveApi(token),saved,sharedClients.current);
      if(!alive.current||currentDriveToken()!==token||state.current.paused)break;
      completed.current.add(before);completed.current.add(signature(saved));state.current.onSaved(saved);
     }catch(e){
      if(e instanceof DriveError&&e.status===401){forgetDriveToken();void restoreDriveConnection();break}
      failed.current.add(before);setErrors(prev=>[...prev,`${project.client} / ${project.name}: ${(e as Error).message}`]);
     }
    }
   }catch(e){if(e instanceof DriveError&&e.status===401)forgetDriveToken();else{for(const p of state.current.projects)failed.current.add(signature(p));setErrors([(e as Error).message])}}
   finally{working.current=false;if(alive.current){setRunning(false);setMessage('');setEpoch(n=>n+1)}}
  })();
 },[token,projects,paused,epoch]);
 function retry(){failed.current.clear();setup.current=null;sharedClients.current.clear();setErrors([]);setEpoch(n=>n+1)}
 return {connected:!!token,running,message,errors,retry};
}
