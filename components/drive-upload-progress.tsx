'use client';
import {useEffect,useState} from 'react';
import {observeDriveUploads,type UploadQueueState} from '@/lib/drive-upload-queue';
export default function DriveUploadProgress({onOpen}:{onOpen:()=>void}){
 const [state,setState]=useState<UploadQueueState|null>(null);
 useEffect(()=>observeDriveUploads({changed:setState,failed:()=>{},finished:()=>{}}),[]);
 if(!state?.active)return null;
 const percent=Math.round(state.percent);
 return <button type="button" className="rr-header-upload" onClick={onOpen} aria-label={`Open Google Drive: uploading ${percent}%, ${state.completed} of ${state.total} files processed`} title="View uploads in Google Drive"><span><strong>Uploading</strong><span>{percent}%</span></span><progress aria-label="Overall Drive upload progress" max={100} value={state.percent}/><small>{state.completed} / {state.total} files</small></button>;
}
