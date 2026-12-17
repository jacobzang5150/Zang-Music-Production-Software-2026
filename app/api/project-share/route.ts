import {getChatGPTUser} from '../../chatgpt-auth';
import {manageShare} from '@/lib/project-share-store';
import {shareOptionsSchema,shareProjectIdSchema} from '@/lib/project-share';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
async function handle(req:Request,action:'read'|'save'|'revoke'){
 const user=await getChatGPTUser();if(!user)return reply({error:'Sign in to manage sharing.'},401);
 const options=action==='save'?shareOptionsSchema.safeParse(await req.json().catch(()=>null)):null;
 const id=shareProjectIdSchema.safeParse(options?.success?options.data.id:new URL(req.url).searchParams.get('id'));
 if(!id.success||(action==='save'&&!options?.success))return reply({error:'Invalid share settings.'},400);
 try{
  const result=await manageShare(user.userId,id.data,action,options?.success?options.data:undefined);
  return result?reply(result):reply({error:'Project unavailable.'},404);
 }catch{return reply({error:'Could not update sharing. Please try again.'},503)}
}
export const GET=(req:Request)=>handle(req,'read');
export const PUT=(req:Request)=>handle(req,'save');
export const DELETE=(req:Request)=>handle(req,'revoke');
