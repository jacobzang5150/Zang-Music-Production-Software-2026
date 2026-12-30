import type {Project} from './projects.ts';

export const firstAutomaticRecapYear = 2026;
export const yearlyRecapReceiptPrefix = 'yearly-wrapped:';

export function latestReleasedRecapYear(now:Date,tz:string):number {
 const parts=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:tz}).formatToParts(now);
 const year=Number(parts.find(p=>p.type==='year')!.value),month=Number(parts.find(p=>p.type==='month')!.value),day=Number(parts.find(p=>p.type==='day')!.value);
 return month===12&&day>=30?year:year-1;
}

export function yearlyRecapReceipt(year:number):string {
 return yearlyRecapReceiptPrefix+year;
}

export type Recap = {
 year:number;
 counts:Record<string,number>;
 topClient:string;
 fastest:{name:string;days:number}|null;
 longest:{name:string;days:number}|null;
 unknownDuration:number;
 method:string;
};
export type RecapProjectRecord={
 id:string;
 data:Pick<Project,'type'|'client'|'name'|'deliveredAt'>;
 created_at?:string|null;
};

export function buildYearRecap(records:RecapProjectRecord[],year:number,tz:string):Recap{
 const fmt=new Intl.DateTimeFormat('en-US',{year:'numeric',timeZone:tz});
 const inYear=(value?:string|null)=>!!value&&Number.isFinite(Date.parse(value))&&Number(fmt.format(new Date(value)))===year;
 const delivered=records.filter(r=>inYear(r.data.deliveredAt)),counts:Record<string,number>={Single:0,EP:0,LP:0,Overdub:0},clients=new Map<string,number>();
 for(const r of delivered){const p=r.data;counts[p.type]++;clients.set(p.client,(clients.get(p.client)||0)+1)}
 const durations=delivered.filter(r=>r.created_at&&new Date(r.created_at)<=new Date(r.data.deliveredAt!)).map(r=>({name:r.data.client+' — '+r.data.name,days:Math.max(0,(Date.parse(r.data.deliveredAt!)-Date.parse(r.created_at!))/86400000)})).sort((a,b)=>a.days-b.days);
 const topClient=[...clients].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]||'No records yet';
 return {year,counts,topClient,fastest:durations[0]||null,longest:durations.at(-1)||null,unknownDuration:delivered.length-durations.length,method:'Projects delivered in your local calendar year. Duration runs from recorded project creation to delivery. Older projects without creation dates are excluded from duration rankings.'};
}

export function recapSlides(data:Recap):[string,string][]{
 const duration=(d:Recap['fastest'])=>d?d.name+' · '+Math.round(d.days)+' days':'No recorded start dates';
 return [
  ['Your year in Record Room',String(data.year)],
  ['Records delivered',data.counts.Single+' singles · '+data.counts.EP+' EPs · '+data.counts.LP+' LPs · '+data.counts.Overdub+' overdubs'],
  ['Your most frequent client',data.topClient],
  ['Your fastest project',duration(data.fastest)],
  ['Your longest project',duration(data.longest)],
  ['Behind the numbers',data.method+' '+data.unknownDuration+' projects without usable start dates.']
 ];
}
