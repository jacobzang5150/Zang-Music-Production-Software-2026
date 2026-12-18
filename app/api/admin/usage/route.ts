import {z} from 'zod';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
import {rpc} from '@/lib/project-share-store';
import {isUsageOwnerEmail,canViewAccountUsage,type UsageAccount,type UsageSummary} from '@/lib/account-usage';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 const user=await getChatGPTUser();if(!user)return reply({error:'Sign in required.'},401);
 if(!isUsageOwnerEmail(user.email))return reply({error:'Owner access required.'},403);
 const db=await serverAuth(),permission=await db.rpc('rr_is_admin');
 if(permission.error||!canViewAccountUsage(user.email,permission.data))return reply({error:'Owner access required.'},403);
 const account=new URL(req.url).searchParams.get('id');
 try{
  if(account===null){
   const {data,error}=await db.rpc('rr_manage_accounts');
   if(error)return reply({error:'Could not load accounts.'},503);
   const users=(data as {users?:UsageAccount[]})?.users||[];
   return reply({users:users.map(({id,email,name,createdAt,verified,protected:owner})=>({id,email,name,createdAt,verified,protected:owner}))});
  }
  if(!z.string().uuid().safeParse(account).success)return reply({error:'Invalid account.'},400);
  const summary=await rpc<UsageSummary|null>('rr_admin_usage_summary',{p_admin:user.id,p_account:account});
  return summary?reply(summary):reply({error:'Account no longer exists.'},404);
 }catch{return reply({error:'Could not load account usage.'},503)}
}
