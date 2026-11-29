export async function GET(){
 try{const r=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!},cache:'no-store'});if(!r.ok)throw Error();const settings=await r.json() as {external?:{google?:boolean}};
 return Response.json({google:settings.external?.google===true},{headers:{'Cache-Control':'no-store'}})
 }catch{return Response.json({google:false},{headers:{'Cache-Control':'no-store'}})}
}
