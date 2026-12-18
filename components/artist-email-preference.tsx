'use client';
import {useState} from 'react';
export default function ArtistEmailPreference({confirmation}:{confirmation:string}){
 const [busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState('');
 async function submit(){
  if(busy||done)return;setBusy(true);setError('');
  try{
   const r=await fetch('/api/artist-notifications/preference',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation,action:'unsubscribe'})});
   const data=await r.json() as {error?:string};
   if(!r.ok)throw Error(data.error||'Please try again shortly.');setDone(true);
  }catch(e){setError(e instanceof Error?e.message:'Please try again shortly.')}
  finally{setBusy(false)}
 }
 return <div className="artist-email-preference"><h1>{done?'You’re unsubscribed':'Unsubscribe from notifications'}</h1><p>{done?'You will no longer receive project progress emails.':'Stop receiving email updates for this project.'}</p>
 {!done&&<button type="button" onClick={submit} disabled={busy}>{busy?'Please wait…':'Unsubscribe'}</button>}{error&&<p role="alert">{error}</p>}</div>;
}
