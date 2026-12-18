import type {UsageFeature} from './account-usage';
const sent=new Map<UsageFeature,{day:string;at:number}>();
// Best effort, never part of any project save or UI loading state.
export function recordUsage(feature:UsageFeature){
 if(typeof document==='undefined'||document.visibilityState!=='visible')return;
 const now=Date.now(),day=new Date(now).toISOString().slice(0,10),previous=sent.get(feature);
 if(previous?.day===day&&(feature!=='workspace'||now-previous.at<15*60_000))return;
 sent.set(feature,{day,at:now});
 void fetch('/api/usage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({feature}),keepalive:true})
  .then(r=>{if(!r.ok&&sent.get(feature)?.at===now)sent.delete(feature)})
  .catch(()=>{if(sent.get(feature)?.at===now)sent.delete(feature)});
}
