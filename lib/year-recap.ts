import type {Project} from './projects.ts';

export const firstAutomaticRecapYear = 2026;
export const yearlyRecapReceiptPrefix = 'yearly-wrapped:';

export function availableRecapYear(now:Date,tz:string):number|null {
 const parts=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:tz}).formatToParts(now);
 const year=Number(parts.find(p=>p.type==='year')!.value),month=Number(parts.find(p=>p.type==='month')!.value),day=Number(parts.find(p=>p.type==='day')!.value);
 return year>=firstAutomaticRecapYear&&month===12&&day>=15?year:null;
}

export function yearlyRecapReceipt(year:number):string {
 return yearlyRecapReceiptPrefix+year;
}

export type Recap = {
 year:number;
 counts:Record<string,number>;
 workload:{projects:number;songs:number;checkoffs:number};
 topClient:string;
 fastest:{name:string;days:number}|null;
 longest:{name:string;days:number}|null;
 unknownDuration:number;
 method:string;
};
export type RecapProjectRecord={
 id:string;
 data:Pick<Project,'type'|'client'|'name'|'deliveredAt'|'startDate'>&Partial<Pick<Project,'songs'>>;
 created_at?:string|null;
};

export function buildYearRecap(records:RecapProjectRecord[],year:number,tz:string):Recap{
 const fmt=new Intl.DateTimeFormat('en-US',{year:'numeric',timeZone:tz});
 const yearOf=(value?:string|null)=>value&&Number.isFinite(Date.parse(value))?Number(fmt.format(new Date(value))):null;
 const inYear=(value?:string|null)=>yearOf(value)===year;
 // Include projects spanning the year, not just deliveries. The start date is a
 // calendar date, so do not shift it through UTC. Fall back to creation for older projects.
 const worked=records.filter(r=>{
  const p=r.data,deliveryYear=yearOf(p.deliveredAt);
  if(deliveryYear===year)return true;
  if(deliveryYear!==null&&deliveryYear<year)return false;
  const startYear=p.startDate&&/^\d{4}-\d{2}-\d{2}$/.test(p.startDate)?Number(p.startDate.slice(0,4)):yearOf(r.created_at);
  return startYear!==null?startYear<=year:!p.deliveredAt;
 });
 const workload={projects:worked.length,songs:0,checkoffs:0};
 for(const r of worked){const songs=r.data.songs||[];workload.songs+=songs.length;workload.checkoffs+=songs.reduce((sum,song)=>sum+new Set(song.completed||[]).size,0)}

 const delivered=records.filter(r=>inYear(r.data.deliveredAt)),counts:Record<string,number>={Single:0,EP:0,LP:0,Overdub:0},clients=new Map<string,number>();
 for(const r of delivered){const p=r.data;counts[p.type]++;clients.set(p.client,(clients.get(p.client)||0)+1)}
 const durations=delivered.filter(r=>r.created_at&&new Date(r.created_at)<=new Date(r.data.deliveredAt!)).map(r=>({name:r.data.client+' — '+r.data.name,days:Math.max(0,(Date.parse(r.data.deliveredAt!)-Date.parse(r.created_at!))/86400000)})).sort((a,b)=>a.days-b.days);
 const topClient=[...clients].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]||'No records yet';
 return {year,counts,workload,topClient,fastest:durations[0]||null,longest:durations.at(-1)||null,unknownDuration:delivered.length-durations.length,method:'Delivery statistics use your local calendar year. Workload includes projects spanning the year, their current song entries and checked stages/substages. Duration runs from recorded project creation to delivery; older projects without creation dates are excluded from duration rankings.'};
}

export function recapSlides(data:Recap):[string,string][]{
 const duration=(d:Recap['fastest'])=>d?d.name+' · '+Math.round(d.days)+' days':'No recorded start dates';
 return [
  ['Your year in Record Room',String(data.year)],
  ['Records delivered',data.counts.Single+' singles · '+data.counts.EP+' EPs · '+data.counts.LP+' LPs · '+data.counts.Overdub+' overdubs'],
  ['Your workload',data.workload.projects+' projects · '+data.workload.songs+' song entries · '+data.workload.checkoffs+' stage checkoffs'],
  ['Your most frequent client',data.topClient],
  ['Your fastest project',duration(data.fastest)],
  ['Your longest project',duration(data.longest)],
  ['Behind the numbers',data.method+' '+data.unknownDuration+' projects without usable start dates.']
 ];
}
