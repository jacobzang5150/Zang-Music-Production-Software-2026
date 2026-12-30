// Each record has one writer. A failed write holds subsequent edits for retry.
type Write = (revision:number|undefined)=>Promise<number|void>;
type Lane = {jobs:Write[]; revision?:number; error?:string; running?:Promise<void>};
export class BackgroundWrites {
 private lanes=new Map<string,Lane>();
 private listeners=new Set<()=>void>();
 version=0;
 subscribe=(notify:()=>void)=>{this.listeners.add(notify);return ()=>{this.listeners.delete(notify)}};
 snapshot=()=>this.version;
 private notify(){this.version++;this.listeners.forEach(fn=>fn())}
 pending(prefix=''){return [...this.lanes.keys()].some(key=>key.startsWith(prefix))}
 failures(){return [...this.lanes].filter(([,lane])=>lane.error).map(([key,lane])=>({key,error:lane.error}))}
 enqueue(key:string,job:Write){
  const lane:Lane=this.lanes.get(key)??{jobs:[]};
  this.lanes.set(key,lane);lane.jobs.push(job);
  if(!lane.running&&!lane.error)this.start(key,lane);
  this.notify();
 }
 retry(key:string){const lane=this.lanes.get(key);if(lane?.error){this.start(key,lane);this.notify()}}
 private start(key:string,lane:Lane){
  lane.error=undefined;
  lane.running=Promise.resolve().then(async()=>{
   try{
    while(lane.jobs.length){
     const result=await lane.jobs[0](lane.revision);
     if(typeof result==='number')lane.revision=result;
     lane.jobs.shift();
    }
    this.lanes.delete(key);
   }catch(e){lane.error=(e instanceof Error?e.message:String(e))||'Save failed'}
   finally{lane.running=undefined;this.notify()}
  });
 }
 async drain(prefix=''){while(this.pending(prefix))await this.wait(...[...this.lanes.keys()].filter(key=>key.startsWith(prefix)))}
 async wait(...keys:string[]){
  for(const key of keys){
   while(this.lanes.has(key)){
    const lane=this.lanes.get(key)!;
    if(lane.error)throw Error(lane.error);
    await lane.running;
   }
  }
 }
}
export const writes=new BackgroundWrites();
