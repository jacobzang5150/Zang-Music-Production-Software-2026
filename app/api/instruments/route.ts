import {getChatGPTUser} from '../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
export async function GET(){
 const user=await getChatGPTUser();if(!user)return new Response(null,{status:401});
 const {data,error}=await (await serverAuth()).from('rr_instruments').select('name').eq('owner',user.id).order('name');
 return Response.json(error?{error:'Could not load instruments.'}:data?.map(v=>v.name)||[],{status:error?503:200,headers:{'Cache-Control':'no-store'}})
}
