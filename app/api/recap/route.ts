import {getChatGPTUser} from '../../chatgpt-auth';
import {buildYearRecap,type RecapProjectRecord} from '@/lib/year-recap';
export async function GET(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 const owner=u.userId;const year=Number(new URL(req.url).searchParams.get('year')),tz=new URL(req.url).searchParams.get('tz')||'UTC';
 if(!Number.isInteger(year)||year<2020||year>2100)return new Response(null,{status:400});
 try{
 const now=new Date(),local=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:tz}).formatToParts(now);
 const current=Number(local.find(x=>x.type==='year')!.value),month=local.find(x=>x.type==='month')!.value,day=local.find(x=>x.type==='day')!.value;
 if(year>current||year===current&&!(month==='12'&&day==='31'))return Response.json({error:'Your recap opens on December 31.'},{status:404});
 const root=process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/',key=process.env.SUPABASE_SECRET_KEY!;
 const records:RecapProjectRecord[]=[];
 for(let offset=0;;offset+=500){
  const q=new URLSearchParams({owner:'eq.'+owner,select:'id,data,created_at',order:'id.asc',limit:'500',offset:String(offset)});
  const r=await fetch(root+'studio_projects?'+q,{headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key})},cache:'no-store'});
  if(!r.ok)throw Error('Could not load year data.');
  const rows=await r.json() as RecapProjectRecord[];records.push(...rows);if(rows.length<500)break;
 }
 return Response.json(buildYearRecap(records,year,tz),{headers:{'Cache-Control':'no-store'}})
 }catch{return Response.json({error:'Could not load your recap. Please retry.'},{status:503})}
}
