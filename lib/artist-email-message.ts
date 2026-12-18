import {z} from 'zod';
export const artistEmailSchema=z.string().trim().email().max(254).transform(v=>v.toLowerCase());
export const artistEmailJobSchema=z.object({
 id:z.string().uuid(),kind:z.enum(['welcome','progress']),attempt:z.number().int(),
 email:artistEmailSchema,confirmation:z.string().regex(/^[a-f0-9]{64}$/),token:z.string().regex(/^[a-f0-9]{64}$/),
 project:z.string().min(1).max(80),payload:z.unknown()
});
export type ArtistEmailJob=z.infer<typeof artistEmailJobSchema>;
const progressPayload=z.object({completed:z.array(z.object({song:z.string(),stage:z.string(),parent:z.string().nullable()})).min(1)});
const origin='https://recordroomhq.com';
export function artistEmailMessage(job:ArtistEmailJob){
 const unsubscribe=origin+'/notifications/'+job.confirmation+'?action=unsubscribe';
 const count=job.kind==='progress'?progressPayload.parse(job.payload).completed.length:0;
 const subject=job.kind==='welcome'?'Record Room email notifications':'Record Room project progress update';
 const title=job.kind==='welcome'?'You’re subscribed':count===1?'A stage has been checked off':count+' stages have been checked off';
 const body=job.kind==='welcome'?'You’re now subscribed to optional progress updates for a project in Record Room.':'New progress has been recorded in a project you’re following.';
 // An unverified address must not receive a private project name, stage name or
 // the bearer share link. The artist uses their original Artist View link.
 const detail='Open the original Artist View link from your producer to see the project.';
 const footer='If you no longer want these updates, unsubscribe at any time.';
 return {subject,text:title+'\n\n'+body+'\n'+detail+'\n\n'+footer+' '+unsubscribe,
 html:'<div style="font-family:Arial,sans-serif;max-width:580px;margin:24px auto;color:#272329"><div style="font-size:13px;font-weight:700;letter-spacing:2px;color:#b52e43">RECORD ROOM</div><h2>'+title+'</h2><p>'+body+'</p><p>'+detail+'</p><p style="color:#67616c;font-size:12px">'+footer+' <a href="'+unsubscribe+'">Unsubscribe</a>.</p></div>'};
}
