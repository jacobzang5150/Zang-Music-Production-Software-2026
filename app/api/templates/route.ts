import {getChatGPTUser} from '../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
import {BudgetModelSchema} from '@/lib/budget-model';
import {preset} from '@/lib/rr-preset';
export async function GET(){const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});const db=await serverAuth();const {data:{user},error:authError}=await db.auth.getUser();if(!user||authError)return new Response(null,{status:401});const {data,error}=await db.from('rr_templates').select('name,model').eq('owner',u.id).order('name');return Response.json(error?{error:'Could not load templates.'}:{items:data,seen:user.user_metadata.rr_budget_seen===true,defaultName:user.user_metadata.rr_default_template||''},{status:error?503:200})}
export async function PUT(req:Request){const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});const input=await req.json() as {name?:string;model?:unknown;makeDefault?:boolean};const name=String(input.name||'').trim(),model=BudgetModelSchema.safeParse(input.model);if(!name||name.length>80||name.toLowerCase()==='template'||!model.success)return Response.json({error:'Enter a different template name.'},{status:400});const db=await serverAuth();const {error}=await db.from('rr_templates').upsert({owner:u.id,name,model:preset(model.data)});if(!error&&input.makeDefault===true){const result=await db.auth.updateUser({data:{rr_default_template:name,rr_budget_seen:true}});if(result.error)return Response.json({error:'Template saved, but the default could not be set. Retry saving.'},{status:503})}return Response.json(error?{error:'Could not save template.'}:{ok:true},{status:error?503:200})}

export async function PATCH(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 const db=await serverAuth(),body=await req.text();if(!body){const {error}=await db.auth.updateUser({data:{rr_budget_seen:true}});return Response.json({ok:!error},{status:error?503:200})}
 let name:unknown;try{name=JSON.parse(body).name}catch{return Response.json({error:'Invalid template.'},{status:400})}
 if(typeof name!=='string'||name.length>80)return Response.json({error:'Invalid template.'},{status:400});
 if(name){const {data,error}=await db.from('rr_templates').select('name').eq('owner',u.id).eq('name',name).maybeSingle();if(error||!data)return Response.json({error:'Could not find that template.'},{status:error?503:404})}
 const {error}=await db.auth.updateUser({data:{rr_default_template:name}});return Response.json(error?{error:'Could not set the default.'}:{ok:true},{status:error?503:200})
}
export async function DELETE(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 const {name}=await req.json() as {name?:string};if(typeof name!=='string'||!name||name.length>80)return Response.json({error:'Select a saved template.'},{status:400});
 const db=await serverAuth();const {data:{user},error:lookup}=await db.auth.getUser();if(lookup||!user)return new Response(null,{status:401});
 const {error}=await db.from('rr_templates').delete().eq('owner',u.id).eq('name',name);if(error)return Response.json({error:'Could not delete this template.'},{status:503});
 if(user.user_metadata.rr_default_template===name){const {error}=await db.auth.updateUser({data:{rr_default_template:''}});if(error)return Response.json({error:'Template removed. Retry to clear the default.'},{status:503})}
 return Response.json({ok:true})
}
