'use client';
import {useState,type FormEvent} from 'react';
import {Mail} from 'lucide-react';
export default function ArtistEmailNotifications({token,project}:{token:string;project:string}){
 const [email,setEmail]=useState(''),[sending,setSending]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(sending)return;setSending(true);setError(false);setMessage('');
  try{
   const response=await fetch('/api/artist-notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,project,email})});
   const result=await response.json() as {error?:string};
   if(!response.ok)throw Error(result.error||'Unable to request notifications.');
   setMessage('You’re subscribed to project progress emails. You can unsubscribe at any time.');setEmail('');
  }catch(e){setError(true);setMessage(e instanceof Error?e.message:'Please try again shortly.')}
  finally{setSending(false)}
 }
 return <section className="artist-email-card"><div className="artist-email-copy"><Mail size={19} aria-hidden="true"/><div><h2>Email notifications</h2><p>Get an email when a stage or substage is completed on this project.</p></div></div>
 <form onSubmit={submit} className="artist-email-form"><label className="artist-email-label" htmlFor="artist-email">Email address</label><input id="artist-email" type="email" autoComplete="email" placeholder="Your email address" required value={email} maxLength={254} onChange={e=>setEmail(e.target.value)}/><button type="submit" disabled={sending}>{sending?'Subscribing…':'Subscribe'}</button></form>
 {message&&<p role={error?'alert':'status'} className="artist-email-status">{message}</p>}</section>;
}
