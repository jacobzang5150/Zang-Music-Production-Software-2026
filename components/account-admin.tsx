'use client';
import {useEffect,useState} from 'react';
export default function AccountAdmin(){
 const [data,set]=useState<{users:{id:string;email:string;name:string;verified:boolean;protected:boolean;createdAt:string}[];banned:string[]}|null>(null),[error,err]=useState(''),[busy,wait]=useState(false);
 async function load(){const r=await fetch('/api/admin',{cache:'no-store'});if(r.ok)set(await r.json() as NonNullable<typeof data>)}
 useEffect(()=>{void load()},[]);
 async function action(action:string,id?:string,email?:string){if(action!=='unban'&&!confirm(action==='ban'?'Delete this account and all its Record Room data, and block this email from signing up again?':'Permanently delete this account and its Record Room data? Google Drive files stay untouched.'))return;wait(true);try{const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,email})});if(!r.ok)throw Error('Account change failed.');await load()}catch(e){err((e as Error).message)}finally{wait(false)}}
 if(!data)return null;
 return <fieldset><legend>Account management</legend>{data.users.map(u=><div key={u.id}><strong>{u.name.trim()||u.email}</strong><p>{u.email} · {u.verified?'Verified':'Unverified'} · {new Date(u.createdAt).toLocaleDateString()}</p>{!u.protected&&<><button type="button" disabled={busy} onClick={()=>action('delete',u.id)}>Delete account</button><button type="button" disabled={busy} onClick={()=>action('ban',u.id)}>Delete and ban email</button></>}</div>)}{data.banned.map(email=><div key={email}>{email}<button type="button" disabled={busy} onClick={()=>action('unban',undefined,email)}>Unban</button></div>)}{error&&<p role="alert">{error}</p>}</fieldset>
}
