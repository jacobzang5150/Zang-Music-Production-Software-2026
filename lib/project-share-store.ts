import 'server-only';
import {randomBytes} from 'node:crypto';
import {cache} from 'react';
import {projectShareView,shareTokenSchema,shareProjectIdSchema,type OwnerShare} from './project-share';

async function rpc<T>(name:string,body:Record<string,unknown>):Promise<T>{
 const key=process.env.SUPABASE_SECRET_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!key||!url)throw Error('Database unavailable');
 const headers:Record<string,string>={apikey:key,'Content-Type':'application/json'};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 const response=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});
 if(!response.ok)throw Error('Could not access project sharing');
 return await response.json() as T;
}
export async function manageShare(owner:string,id:string,action:'read'|'save'|'revoke',options?:{includeOther:boolean;showBudget:boolean;includePast:boolean}){
 return rpc<OwnerShare|null>('studio_manage_project_share_v2',{
  p_owner:owner,p_project:id,p_action:action,p_token:action==='save'?randomBytes(32).toString('hex'):null,
  p_include_other:options?.includeOther??false,p_show_budget:options?.showBudget??false,p_include_past:options?.includePast??false
 });
}
export const readShare=cache(async function(token:string,id?:string){
 if(!shareTokenSchema.safeParse(token).success||(id!==undefined&&!shareProjectIdSchema.safeParse(id).success))return null;
 const raw=await rpc<unknown>('studio_read_project_share',{p_token:token,p_project:id??null});
 return raw?projectShareView(raw):null;
});
