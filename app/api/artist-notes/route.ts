import {getChatGPTUser} from '../../chatgpt-auth';
import {rpc} from '@/lib/project-share-store';
import {shareProjectIdSchema} from '@/lib/project-share';
import {artistNotesRequestSchema,artistNotesSchema} from '@/lib/artist-notes';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:Request){
 // Require JSON and a limited payload. Tokens are sent in the body rather than URL logs.
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Invalid request.'},400);
 const length=Number(req.headers.get('content-length')||0);
 if(length>70000)return reply({error:'Notes are too long.'},413);
 const raw=await req.text().catch(()=>'');
 if(raw.length>70000)return reply({error:'Notes are too long.'},413);
 let json:unknown;try{json=JSON.parse(raw)}catch{return reply({error:'Invalid request.'},400)}
 const input=artistNotesRequestSchema.safeParse(json);
 if(!input.success)return reply({error:'Invalid notes or shared project.'},400);
 const data=input.data;
 try{
  const result=await rpc<unknown>('studio_artist_notes_shared',{
   p_token:data.token,p_project:data.project,p_notes:data.action==='save'?data.notes:null,p_revision:data.action==='save'?data.revision:null
  });
  if(result===null)return reply({error:'This shared project is unavailable.'},404);
  const notes=artistNotesSchema.parse(result);
  return reply(notes,notes.conflict?409:200);
 }catch{return reply({error:'Could not load or save notes. Please try again.'},503)}
}
export async function GET(req:Request){
 const user=await getChatGPTUser();if(!user)return reply({error:'Sign in required.'},401);
 const project=shareProjectIdSchema.safeParse(new URL(req.url).searchParams.get('project'));
 if(!project.success)return reply({error:'Invalid project.'},400);
 try{
  const result=await rpc<unknown>('studio_artist_notes_owner',{p_owner:user.userId,p_project:project.data});
  return result===null?reply({error:'Project unavailable.'},404):reply(artistNotesSchema.parse(result));
 }catch{return reply({error:'Could not load artist notes.'},503)}
}
