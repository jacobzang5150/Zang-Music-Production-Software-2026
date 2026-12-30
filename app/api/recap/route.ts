import {getChatGPTUser} from '../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
import {buildYearRecap,availableRecapYear,yearlyRecapReceipt,type RecapProjectRecord} from '@/lib/year-recap';

const headers={'Cache-Control':'no-store'};
const unavailable=()=>Response.json({error:'Could not load your recap. Please retry.'},{status:503,headers});

async function loadRecap(owner:string,year:number,tz:string){
 const root=process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/',key=process.env.SUPABASE_SECRET_KEY!;
 const records:RecapProjectRecord[]=[];
 for(let offset=0;;offset+=500){
  const q=new URLSearchParams({owner:'eq.'+owner,select:'id,data,created_at',order:'id.asc',limit:'500',offset:String(offset)});
  const r=await fetch(root+'studio_projects?'+q,{headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key})},cache:'no-store'});
  if(!r.ok)throw Error('Could not load year data.');
  const rows=await r.json() as RecapProjectRecord[];records.push(...rows);if(rows.length<500)break;
 }
 return buildYearRecap(records,year,tz);
}

export async function GET(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 const params=new URL(req.url).searchParams,year=Number(params.get('year')),tz=params.get('tz')||'UTC';
 if(!Number.isInteger(year)||year<2020||year>2100)return new Response(null,{status:400});
 try{
  if(year!==availableRecapYear(new Date(),tz))return Response.json({error:'Yearly Wrapped is available December 15–31.'},{status:404,headers});
  return Response.json(await loadRecap(u.userId,year,tz),{headers});
 }catch{return unavailable()}
}

// Automatic popup claims the annual receipt once per account across devices.
// Manual opening always calculates current data, even when the receipt exists.
// Only record the receipt after the recap has been successfully generated.
export async function POST(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 try{
  const body=await req.json() as {tz?:unknown;manual?:unknown};
  const tz=typeof body.tz==='string'?body.tz:'UTC';
  const year=availableRecapYear(new Date(),tz),manual=body.manual===true;
  if(year===null)return manual?Response.json({error:'Yearly Wrapped is available December 15–31.'},{status:404,headers}):Response.json({recap:null},{headers});
  const db=await serverAuth(),receipt=yearlyRecapReceipt(year);
  if(!manual){
   const {data:seen,error:readError}=await db.from('rr_release_views').select('release').eq('owner',u.id).eq('release',receipt).maybeSingle();
   if(readError)return unavailable();
   if(seen)return Response.json({recap:null},{headers});
  }
  const recap=await loadRecap(u.userId,year,tz);
  const {data:claimed,error:writeError}=await db.from('rr_release_views').upsert({owner:u.id,release:receipt},{onConflict:'owner,release',ignoreDuplicates:true}).select('release');
  if(writeError)return unavailable();
  return Response.json({recap:manual||claimed?.length?recap:null},{headers});
 }catch{return unavailable()}
}
