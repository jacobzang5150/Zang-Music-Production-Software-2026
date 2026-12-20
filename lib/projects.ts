import { z } from 'zod';
const id=z.string().min(1).max(80);
export const deliverablesUrlSchema=z.string().trim().max(2048).refine(value=>{if(!value)return true;try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!!url.hostname&&!url.username&&!url.password}catch{return false}},'Enter a valid http or https link').optional();
// Legacy numeric values are neutral until a user explicitly selects a rating.
export function currentProjectDate(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')}
export const ProjectSchema=z.object({id,
 startDate:z.string().refine(s=>{if(s==='')return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s},'Enter a valid start date').optional(),
 timer:z.object({elapsedMs:z.number().int().nonnegative().safe(),startedAt:z.number().int().nonnegative().safe().nullable()}).optional(),
 driveClientPending:z.boolean().optional(),driveNamePending:z.boolean().optional(),driveNameSynced:z.string().max(160).optional(),onHold:z.boolean().optional(),deliverablesUrl:deliverablesUrlSchema,driveSharingProcessedUrl:deliverablesUrlSchema,notes:z.string().max(10000,'Notes must be 10,000 characters or fewer.').optional(),clientId:id.optional(),deliveredAt:z.string().datetime().nullable().optional(),paymentReceivedAt:z.string().datetime().nullable().optional(),client:z.string().trim().min(1).max(120),name:z.string().trim().min(1).max(160),type:z.enum(['LP','EP','Single','Overdub']),instrumentType:z.string().trim().min(1).max(120).optional(),guitarType:z.enum(['Acoustic','Electric','Both']).optional(),deadline:z.string().refine(s=>{if(s==='')return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s},'Enter a valid deadline or leave it blank').default(''),priorityEnabled:z.boolean().optional(),priority:z.number().int().min(1).max(5),stages:z.array(z.object({id,name:z.string().trim().min(1).max(80),weight:z.number().min(0).max(100),substages:z.array(z.object({id,name:z.string().trim().min(1).max(80),deadline:z.string().datetime().optional()})).max(30).optional(),deadline:z.string().datetime().optional()})).min(1).max(30),songs:z.array(z.object({id,name:z.string().trim().min(1).max(160),completed:z.array(id)})).min(1).max(100)}).superRefine((p,c)=>{if(p.paymentReceivedAt&&!p.deliveredAt)c.addIssue({code:'custom',message:'Mark the project delivered before recording payment'});if(Math.abs(p.stages.reduce((s,x)=>s+x.weight,0)-100)>.001)c.addIssue({code:'custom',message:'Stage weights must total 100%'});if((p.type==='Single'||p.type==='Overdub')&&p.songs.length!==1)c.addIssue({code:'custom',message:'Singles and overdubs need exactly one song'});if(p.type==='Overdub'&&!p.guitarType&&!p.instrumentType)c.addIssue({code:'custom',message:'Choose or create an instrument'});if(p.type!=='Overdub'&&(p.guitarType||p.instrumentType))c.addIssue({code:'custom',message:'Instrument type applies only to overdubs'});if(new Set(p.stages.map(x=>x.id)).size!==p.stages.length||new Set(p.songs.map(x=>x.id)).size!==p.songs.length)c.addIssue({code:'custom',message:'Duplicate IDs'});const stageIds=p.stages.flatMap(stage=>[stage.id,...(stage.substages||[]).map(child=>child.id)]);
const known=new Set(stageIds);
if(known.size!==stageIds.length)c.addIssue({code:'custom',message:'Duplicate stage ID'});
if(p.songs.some(song=>song.completed.some(id=>!known.has(id))))c.addIssue({code:'custom',message:'Unknown stage'});});
export type Project=z.infer<typeof ProjectSchema>;
export function instrumentName(p:Project){return p.instrumentType||(p.guitarType==='Both'?'Acoustic + electric guitar':p.guitarType?p.guitarType+' guitar':'')}
export function stageComplete(stage:Project['stages'][number],song:Project['songs'][number]){
 return song.completed.includes(stage.id) && (stage.substages||[]).every(child=>song.completed.includes(child.id));
}
export function songProgress(project:Project,song:Project['songs'][number]){
 const completed=new Set(song.completed);
 return project.stages.reduce((total,stage)=>{
  const parentComplete=completed.has(stage.id);
  const substages=stage.substages||[];
  if(!substages.length)return total+(parentComplete?stage.weight:0);
  const checkedSubstages=substages.filter(child=>completed.has(child.id)).length;
  const parentCredit=parentComplete?stage.weight/2:0;
  const substageCredit=(stage.weight/2)*(checkedSubstages/substages.length);
  return total+parentCredit+substageCredit;
 },0);
}
export function progress(p:Project){return p.songs.reduce((v,s)=>v+songProgress(p,s),0)/p.songs.length;}
export function daysLeft(p:Project,today=new Date()){if(!p.deadline||p.onHold)return Infinity;const day=new Date(today.getFullYear(),today.getMonth(),today.getDate());const [y,m,d]=p.deadline.split('-').map(Number);return Math.round((Date.UTC(y,m-1,d)-Date.UTC(day.getFullYear(),day.getMonth(),day.getDate()))/86400000);}
// Favor finishing work: completion raises the multiplier from 1x to 5x.
// Give multi-song projects a baseline boost with diminishing returns as track count grows.
export function score(p:Project,today=new Date(),weightCompletion=true){
 const completion=weightCompletion?Math.max(0,Math.min(100,progress(p)))/100:0;
 const completionBoost=1+4*completion;
 const trackCountBoost=Math.sqrt(Math.max(1,p.songs.length));
 const days=daysLeft(p,today);
 return trackCountBoost*completionBoost*(p.priorityEnabled?1+(p.priority-3)*0.2:1)/Math.max(1,(Number.isFinite(days)?days:30)+1);
}
export function rankProjects(ps:Project[],today=new Date(),weightCompletion=true){return [...ps].filter(p=>!p.deliveredAt).sort((a,b)=>{const da=daysLeft(a,today),db=daysLeft(b,today);return Number(!!a.onHold)-Number(!!b.onHold)||Number(db<0)-Number(da<0)||score(b,today,weightCompletion)-score(a,today,weightCompletion)||da-db||a.client.localeCompare(b.client)||a.name.localeCompare(b.name);});}

/** Move a stage in 5-point steps, consuming/giving weight only below it. */
export function adjustStageWeight(stages:Project['stages'],index:number,requested:number):Project['stages'] {
  if(index<0||index>=stages.length-1||!Number.isFinite(requested))return stages;
  const result=stages.map(s=>({...s}));
  const available=100-result.slice(0,index).reduce((sum,s)=>sum+s.weight,0);
  const weight=Math.max(0,Math.min(available,Math.round(requested/5)*5));
  let difference=weight-result[index].weight;
  result[index].weight=weight;
  if(difference<0)result[index+1].weight-=difference;
  else for(let i=index+1;i<result.length&&difference>0;i++){
    const take=Math.min(result[i].weight,difference);
    result[i].weight-=take;difference-=take;
  }
  return result;
}
/** Deleting a stage gives its weight to the next stage, or the new last stage. */
export function removeStage(stages:Project['stages'],index:number):Project['stages'] {
  if(stages.length===1||index<0||index>=stages.length)return stages;
  const result=stages.filter((_,i)=>i!==index).map(s=>({...s}));
  result[Math.min(index,result.length-1)].weight+=stages[index].weight;
  return result;
}

export function newOverdub(idFactory:()=>string=()=>crypto.randomUUID()):Project&{revision:number}{
  return {id:idFactory(),revision:0,startDate:currentProjectDate(),client:'',name:'',type:'Overdub',deadline:'',priority:3,
    stages:[{id:idFactory(),name:'Tracking',weight:70},{id:idFactory(),name:'Revisions',weight:30}],
    songs:[{id:idFactory(),name:'',completed:[]}]};
}
export function isSettled(p:Project){return !!(p.deliveredAt&&p.paymentReceivedAt);}
export function matchesProjectFilter(p:Project,filter:string){
 if(filter==='Completed')return isSettled(p);
 if(isSettled(p))return false;
 return filter==='Awaiting payment'?!!p.deliveredAt:true;
}
export function projectBars(projects:Project[]){return projects.filter(p=>!isSettled(p)).sort((a,b)=>Number(!!a.onHold)-Number(!!b.onHold)||a.client.localeCompare(b.client)||a.name.localeCompare(b.name)).map(p=>({id:p.id,name:p.name,client:p.client,type:p.type,value:progress(p)}));}

export function blankStages(idFactory:()=>string=()=>crypto.randomUUID()):Project['stages']{
  return Array.from({length:5},()=>({id:idFactory(),name:'',weight:20}));
}
export function newProject(idFactory:()=>string=()=>crypto.randomUUID()):Project&{revision:number}{
  return {id:idFactory(),revision:0,startDate:currentProjectDate(),client:'',name:'',type:'EP',deadline:'',priority:3,stages:blankStages(idFactory),songs:[{id:idFactory(),name:'',completed:[]}]};
}
export function startDateLabel(p:Pick<Project,'startDate'>){
  return p.startDate?new Date(p.startDate+'T12:00:00').toLocaleDateString():'—';
}

export function deadlineLabel(p:Project,options?:Intl.DateTimeFormatOptions){
  return p.deadline?new Date(p.deadline+'T12:00:00').toLocaleDateString(undefined,options):'No deadline';
}

const PAYMENT_DAY_MS=24*60*60*1000;
export const PAYMENT_WINDOW_MS=30*PAYMENT_DAY_MS;
export function paymentStatus(p:Project,now=new Date()){
  if(!p.deliveredAt)return {state:'undelivered' as const,daysRemaining:null,daysOverdue:null,dueAt:null};
  const dueAt=new Date(new Date(p.deliveredAt).getTime()+PAYMENT_WINDOW_MS);
  if(p.paymentReceivedAt)return {state:'paid' as const,daysRemaining:null,daysOverdue:null,dueAt};
  const difference=dueAt.getTime()-now.getTime();
  return {state:difference<=0?'overdue' as const:'pending' as const,
    daysRemaining:Math.max(0,Math.ceil(difference/PAYMENT_DAY_MS)),
    daysOverdue:difference<=0?Math.floor(-difference/PAYMENT_DAY_MS):null,dueAt};
}
export function paymentStatusLabel(status:ReturnType<typeof paymentStatus>){
  if(status.state==='undelivered')return 'Not delivered';
  if(status.state==='paid')return 'Payment received';
  if(status.state==='overdue'){
    const days=status.daysOverdue??0;
    return days===0?'Payment overdue by less than 1 day':`Payment overdue by ${days} ${days===1?'day':'days'}`;
  }
  const days=status.daysRemaining??0;
  return `${days} ${days===1?'day':'days'} until payment is due`;
}
/** Assign timestamps on the server. Ordinary edits never restart the payment clock. */
export function applyDeliveryTransition(previous:Project|undefined,incoming:Project,now=new Date()):Project{
  const deliveredAt=incoming.deliveredAt?(previous?.deliveredAt||now.toISOString()):null;
  const paymentReceivedAt=deliveredAt&&incoming.paymentReceivedAt?(previous?.paymentReceivedAt||now.toISOString()):null;
  return {...incoming,deliveredAt,paymentReceivedAt};
}

// Reordering preserves stage identities, weights and all song completion references.
export function moveStage(stages:Project['stages'],id:string,targetId:string){
 const from=stages.findIndex(s=>s.id===id),to=stages.findIndex(s=>s.id===targetId);
 if(from<0||to<0||from===to)return stages;
 const next=[...stages];const [stage]=next.splice(from,1);next.splice(to,0,stage);return next;
}

// Completion occurs when delivery and payment have both been recorded.
export function completionTime(p:Project){
 return Math.max(Date.parse(p.deliveredAt||'')||0,Date.parse(p.paymentReceivedAt||'')||0);
}
export function compareCompletedProjects(a:Project,b:Project){
 return completionTime(b)-completionTime(a)||a.client.localeCompare(b.client)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
}

export function driveNamePendingAfterSave(previous:Project|undefined,next:Project){
 return previous&&next.name!==previous.name?next.driveNameSynced!==next.name:(next.driveNamePending??previous?.driveNamePending);
}
export function mergeDriveName(project:Project,sync:{expectedName:string;expectedPending:boolean;name:string}):Project|null{
 if(project.name!==sync.expectedName||!!project.driveNamePending!==sync.expectedPending)return null;
 return {...project,name:sync.name,driveNamePending:false,driveNameSynced:sync.name,songs:project.songs.map(song=>(project.type==='Single'||project.type==='Overdub')&&song.name===project.name?{...song,name:sync.name}:song)};
}

export function driveClientPendingAfterSave(previous:Project|undefined,next:Project){
 return previous&&(previous.client!==next.client||previous.clientId!==next.clientId)?true:(next.driveClientPending??previous?.driveClientPending);
}

export function clientProjects(projects:Project[],client:{id:string;name:string},clients:{name:string}[]){
 const normalize=(name:string)=>name.trim().toLowerCase();
 const name=normalize(client.name);
 // Older records may have only a name. Never override a saved link.
 const unique=clients.filter(c=>normalize(c.name)===name).length===1;
 return projects.filter(p=>p.clientId?p.clientId===client.id:unique&&normalize(p.client)===name)
  .sort((a,b)=>Number(isSettled(a))-Number(isSettled(b))||a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));
}
