import {z} from 'zod';
import {shareTokenSchema} from '@/lib/project-share';
import {setArtistEmailPreference} from '@/lib/artist-notifications';
export async function POST(req:Request){
 const data=z.object({confirmation:shareTokenSchema,action:z.literal('unsubscribe')}).safeParse(await req.json().catch(()=>null));
 if(!data.success)return Response.json({error:'This link is invalid.'},{status:400});
 try{
  if(!await setArtistEmailPreference(data.data.confirmation,data.data.action))return Response.json({error:'This link is no longer valid. You can subscribe again in Artist View.'},{status:404});
  return Response.json({ok:true});
 }catch{return Response.json({error:'Please try again shortly.'},{status:503})}
}
