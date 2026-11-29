import {getChatGPTUser} from '../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
import {BudgetModelSchema} from '@/lib/budget-model';
import {preset} from '@/lib/rr-preset';
export async function GET(){const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});const db=await serverAuth();const {data:{user},error:authError}=await db.auth.getUser();if(!user||authError)return new Response(null,{status:401});const [templates,checkpoint]=await Promise.all([db.from('rr_templates').select('name,model').eq('owner',u.id).order('name'),db.from('rr_budget_defaults').select('name,model').eq('owner',u.id).maybeSingle()]);if(templates.error||checkpoint.error)return Response.json({error:'Could not load templates.'},{status:503});return Response.json({items:templates.data,seen:user.user_metadata.rr_budget_seen===true,defaultName:checkpoint.data?.name||'',defaultModel:checkpoint.data?.model||null},{headers:{'Cache-Control':'no-store'}})}
export async function PUT(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});const input=await req.json() as {name?:string;model?:unknown;makeDefault?:boolean;copy?:boolean;clear?:boolean};
 const name=String(input.name||'').trim(),model=BudgetModelSchema.safeParse(input.model);if(!name||name.length>80||!model.success||(input.copy&&['generic','current'].includes(name.toLowerCase())))return Response.json({error:'Choose a different template name.'},{status:400});
 const {error}=await (await serverAuth()).rpc('rr_save_template',{p_name:name,p_model:preset(model.data),p_copy:input.copy===true,p_default:input.makeDefault===true,p_clear:input.clear===true});
 return error?Response.json({error:error.code==='23505'?'That name is already in use. Choose another.':'Could not save template.'},{status:error.code==='23505'?409:503}):Response.json({ok:true})
}
export async function PATCH(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 const db=await serverAuth(),body=await req.text();if(!body){const {error}=await db.auth.updateUser({data:{rr_budget_seen:true}});return Response.json({ok:!error},{status:error?503:200})}
 let name:unknown;try{name=JSON.parse(body).name}catch{return Response.json({error:'Invalid template.'},{status:400})}
 if(typeof name!=='string'||name.length>80)return Response.json({error:'Invalid template.'},{status:400});
 if(!name)return Response.json({error:'Select a saved template.'},{status:400});
 const {data,error}=await db.from('rr_templates').select('model').eq('owner',u.id).eq('name',name).maybeSingle();if(error||!data)return Response.json({error:'Could not find that template.'},{status:error?503:404});
 const saved=await db.from('rr_budget_defaults').upsert({owner:u.id,name,model:data.model});return Response.json(saved.error?{error:'Could not set the default.'}:{ok:true,model:data.model},{status:saved.error?503:200})
}
export async function DELETE(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 const {name}=await req.json() as {name?:string};if(typeof name!=='string'||!name||name==='Generic'||name.length>80)return Response.json({error:'Select a saved template.'},{status:400});
 const db=await serverAuth();const {data:{user},error:lookup}=await db.auth.getUser();if(lookup||!user)return new Response(null,{status:401});
 const {error}=await db.from('rr_templates').delete().eq('owner',u.id).eq('name',name);if(error)return Response.json({error:'Could not delete this template.'},{status:503});
 return Response.json({ok:true})
}
