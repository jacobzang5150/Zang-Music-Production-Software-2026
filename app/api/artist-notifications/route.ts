import {after} from 'next/server';
import {z} from 'zod';
import {shareTokenSchema,shareProjectIdSchema} from '@/lib/project-share';
import {artistEmailSchema} from '@/lib/artist-email-message';
import {artistNotificationsAvailable,subscribeArtist,dispatchArtistNotifications} from '@/lib/artist-notifications';
export const maxDuration=120;
export async function POST(req:Request){
 if(!artistNotificationsAvailable())return Response.json({error:'Email notifications are temporarily unavailable.'},{status:503});
 const data=z.object({token:shareTokenSchema,project:shareProjectIdSchema,email:artistEmailSchema}).safeParse(await req.json().catch(()=>null));
 if(!data.success)return Response.json({error:'Enter a valid email address.'},{status:400});
 try{
  const {token,project,email}=data.data;
  if(!await subscribeArtist(token,project,email))return Response.json({error:'This shared project is unavailable.'},{status:404});
  after(()=>dispatchArtistNotifications({token,project}));
  return Response.json({ok:true});
 }catch{return Response.json({error:'Unable to request notifications. Try again shortly.'},{status:503})}
}
