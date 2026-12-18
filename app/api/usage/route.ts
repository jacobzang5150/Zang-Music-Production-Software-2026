import {z} from 'zod';
import {getChatGPTUser} from '../../chatgpt-auth';
import {usageFeatures} from '@/lib/account-usage';
import {rpc} from '@/lib/project-share-store';
export async function POST(req:Request){
 const input=z.object({feature:z.enum(usageFeatures)}).strict().safeParse(await req.json().catch(()=>null));
 if(!input.success)return new Response(null,{status:400});
 const user=await getChatGPTUser();if(!user)return new Response(null,{status:401});
 try{const ok=await rpc<boolean>('rr_record_usage',{p_owner:user.id,p_feature:input.data.feature});return new Response(null,{status:ok?204:400});}
 catch{return new Response(null,{status:503})}
}
