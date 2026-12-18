import 'server-only';
import {randomBytes} from 'node:crypto';
import {rpc} from './project-share-store';
import {artistEmailJobSchema,artistEmailMessage} from './artist-email-message';
import {z} from 'zod';
export function artistNotificationsAvailable(){return Boolean(process.env.RESEND_API_KEY)}
export async function subscribeArtist(token:string,project:string,email:string){
 return rpc<boolean>('studio_artist_subscribe',{p_token:token,p_project:project,p_email:email,p_confirmation:randomBytes(32).toString('hex')});
}
export async function setArtistEmailPreference(confirmation:string,action:'unsubscribe'){
 return rpc<boolean>('studio_artist_email_preference',{p_confirmation:confirmation,p_action:action});
}
export async function dispatchArtistNotifications(scope:{owner?:string;project?:string;token?:string}={}){
 if(!artistNotificationsAvailable())return;
 try{
  const jobs=z.array(artistEmailJobSchema).parse(await rpc<unknown>('studio_artist_claim_email_jobs',{p_owner:scope.owner??null,p_project:scope.project??null,p_token:scope.token??null}));
  for(const job of jobs){
   let sent=false;
   try{
    const response=await fetch('https://api.resend.com/emails',{
     method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'record-room-artist/'+job.id},
     body:JSON.stringify({from:'Record Room <notifications@recordroomhq.com>',to:[job.email],...artistEmailMessage(job)}),
     signal:AbortSignal.timeout(7000)
    });
    sent=response.ok;
    if(!sent)console.warn('Artist email provider response',response.status);
   }catch{console.warn('Artist email transport failed')}
   await rpc('studio_artist_finish_email_job',{p_id:job.id,p_attempt:job.attempt,p_sent:sent});
   // Stay within Resend's default per-second limit.
   await new Promise(resolve=>setTimeout(resolve,550));
  }
 }catch{console.warn('Artist email queue unavailable; pending updates will retry')}
}
