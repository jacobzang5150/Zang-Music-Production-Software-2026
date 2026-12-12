'use client';
import {useEffect,useSyncExternalStore} from 'react';
import {writes} from '@/lib/background';

export function BackgroundStatus(){
 useSyncExternalStore(writes.subscribe,writes.snapshot,()=>0);
 useEffect(()=>{
  function warn(e:BeforeUnloadEvent){if(writes.pending()){e.preventDefault();e.returnValue=''}}
  function retry(){for(const failure of writes.failures())writes.retry(failure.key)}
  window.addEventListener('beforeunload',warn);window.addEventListener('online',retry);
  return()=>{window.removeEventListener('beforeunload',warn);window.removeEventListener('online',retry)};
 },[]);
 return <div style={{position:'fixed',bottom:'6rem',right:'1rem',maxWidth:'min(90vw,420px)',zIndex:9999}}>
  {writes.failures().map(({key,error})=><div key={key} role="alert" className="error" style={{background:'Canvas',color:'CanvasText',padding:12}}>
   Unsaved {key.split(':')[0]} changes. {error} <button onClick={()=>writes.retry(key)}>Retry</button>
  </div>)}
 </div>;
}
