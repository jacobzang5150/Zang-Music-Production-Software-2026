import {getChatGPTUser} from '../../chatgpt-auth';
import type {Project} from '@/lib/projects';
import type {Invoice} from '@/lib/invoice';
export async function GET(req:Request){
 const u=await getChatGPTUser();if(!u)return new Response(null,{status:401});
 const owner=u.userId;const year=Number(new URL(req.url).searchParams.get('year')),tz=new URL(req.url).searchParams.get('tz')||'UTC';
 if(!Number.isInteger(year)||year<2020||year>2100)return new Response(null,{status:400});
 try{
 const fmt=new Intl.DateTimeFormat('en-US',{year:'numeric',timeZone:tz}),now=new Date(),local=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:tz}).formatToParts(now);
 const current=Number(local.find(x=>x.type==='year')!.value),month=local.find(x=>x.type==='month')!.value,day=local.find(x=>x.type==='day')!.value;
 if(year>current||year===current&&!(month==='12'&&day==='31'))return Response.json({error:'Your recap opens on December 31.'},{status:404});
 const root=process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/',key=process.env.SUPABASE_SECRET_KEY!;
 async function list(table:string){const out:any[]=[];for(let offset=0;;offset+=500){const q=new URLSearchParams({owner:'eq.'+owner,select:'*',order:'id.asc',limit:'500',offset:String(offset)});const r=await fetch(root+table+'?'+q,{headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key})},cache:'no-store'});if(!r.ok)throw Error('Could not load year data.');const rows=await r.json() as {id:string;data:any;created_at?:string}[];out.push(...rows);if(rows.length<500)return out}}
 const [records,invoices]=await Promise.all([list('studio_projects'),list('studio_invoices')]);
 const inYear=(value?:string)=>!!value&&Number(fmt.format(new Date(value)))===year;
 const delivered=records.filter(r=>inYear(r.data.deliveredAt)),counts={Single:0,EP:0,LP:0,Overdub:0},clients=new Map<string,number>();
 for(const r of delivered){const p=r.data as Project;counts[p.type]++;clients.set(p.client,(clients.get(p.client)||0)+1)}
 const byId=new Map(records.map(r=>[r.id,r]));let fees=0,missing=0;const earnings=new Map<string,number>();
 for(const r of invoices){const inv=r.data as Invoice,members=inv.projects.map(p=>byId.get(p.id));if(!members.length||members.some(p=>!p?.data.paymentReceivedAt))continue;
 const paid=members.map(p=>p.data.paymentReceivedAt).sort().at(-1);if(!inYear(paid))continue;
 const sum=inv.lines.filter(l=>l.included&&l.kind==='fee').reduce((v,l)=>v+Math.round(l.amount*100),0);fees+=sum;earnings.set(inv.billTo,(earnings.get(inv.billTo)||0)+sum)}
 for(const r of records.filter(r=>inYear(r.data.paymentReceivedAt)))if(!invoices.some(i=>i.data.projects.some((p:any)=>p.id===r.id)))missing++;
 const durations=delivered.filter(r=>r.created_at&&new Date(r.created_at)<=new Date(r.data.deliveredAt)).map(r=>({name:r.data.client+' — '+r.data.name,days:Math.max(0,(Date.parse(r.data.deliveredAt)-Date.parse(r.created_at))/86400000)})).sort((a,b)=>a.days-b.days);
 const top=(map:Map<string,number>)=>[...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]||'No records yet';
 return Response.json({year,counts,topClient:top(clients),fees:fees/100,topPaying:top(earnings),fastest:durations[0]||null,longest:durations.at(-1)||null,missing,unknownDuration:delivered.length-durations.length,method:'Projects delivered in your local calendar year. Income counts fee lines on fully paid invoices, once per shared invoice; reimbursements excluded. Duration runs from recorded project creation to delivery. Older projects without creation dates are excluded from duration rankings.'},{headers:{'Cache-Control':'no-store'}})
 }catch{return Response.json({error:'Could not load your recap. Please retry.'},{status:503})}
}
