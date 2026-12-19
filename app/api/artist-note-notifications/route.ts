import {getChatGPTUser} from '../../chatgpt-auth';
import {rpc} from '@/lib/project-share-store';
import {artistNoteAcknowledgmentSchema,artistNoteNotificationsSchema} from '@/lib/artist-note-notifications';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(){
 const user=await getChatGPTUser();if(!user)return reply({error:'Sign in required.'},401);
 try{
  const data=await rpc<unknown>('studio_artist_note_notifications',{p_owner:user.userId});
  return reply(artistNoteNotificationsSchema.parse(data));
 }catch{return reply({error:'Could not load artist note notifications.'},503)}
}
export async function POST(req:Request){
 const user=await getChatGPTUser();if(!user)return reply({error:'Sign in required.'},401);
 const input=artistNoteAcknowledgmentSchema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return reply({error:'Invalid notification IDs.'},400);
 try{
  await rpc<number>('studio_artist_note_notifications_read',{p_owner:user.userId,p_ids:input.data.ids});
  return reply({ok:true});
 }catch{return reply({error:'Could not clear artist note notifications.'},503)}
}
