import type {Recap} from './year-recap.ts';

export const posterWidth=960,posterHeight=640,posterScale=3;
export type PosterStat={label:string;value:number};

export function recapPosterContent(data:Recap){
 return {
  delivered:[{label:'Singles',value:data.counts.Single},{label:'EPs',value:data.counts.EP},{label:'LPs',value:data.counts.LP},{label:'Overdubs',value:data.counts.Overdub}] as PosterStat[],
  workload:[{label:'Projects',value:data.workload.projects},{label:'Song entries',value:data.workload.songs},{label:'Stage checkoffs',value:data.workload.checkoffs}] as PosterStat[],
  client:data.topClient,
  fastest:data.fastest,
  longest:data.longest
 };
}

export function recapPosterDescription(data:Recap){
 const p=recapPosterContent(data),stats=(items:PosterStat[])=>items.map(s=>s.value+' '+s.label).join(', ');
 const duration=(r:Recap['fastest'])=>r?r.name+', '+Math.round(r.days)+' days':'Not recorded';
 return `Record Room ${data.year} Yearly Wrapped. Delivered: ${stats(p.delivered)}. Workload: ${stats(p.workload)}. Most frequent client: ${p.client}. Fastest project: ${duration(p.fastest)}. Longest project: ${duration(p.longest)}.`;
}

// The preview is the same high-resolution artwork that goes into the PDF.
// Use the current Wrapped theme tokens rather than fixing the artwork to red.
export async function renderRecapPoster(canvas:HTMLCanvasElement,data:Recap,sample=false){
 await Promise.all([
  document.fonts.load('700 48px "RR Wrapped Display"'),
  document.fonts.load('400 18px "RR Wrapped Body"')
 ]).catch(()=>{});
 const style=getComputedStyle(canvas);
 const token=(name:string,fallback:string)=>style.getPropertyValue(name).trim()||fallback;
 const colors={
  base:token('--tone-130e16','#130e16'),mid:token('--tone-201019','#201019'),edge:token('--tone-361520','#361520'),
  ink:token('--tone-f8eff3','#f8eff3'),muted:token('--tone-e1b5c3','#e1b5c3'),accent:token('--tone-ff8da6','#ff8da6'),
  line:token('--tone-613143','#613143'),groove:token('--tone-563040','#563040'),label:token('--tone-d64e70','#d64e70')
 };
 canvas.width=posterWidth*posterScale;canvas.height=posterHeight*posterScale;
 const context=canvas.getContext('2d');if(!context)throw Error('Unable to render recap artwork.');
 const ctx:CanvasRenderingContext2D=context;
 ctx.scale(posterScale,posterScale);
 const p=recapPosterContent(data);
 const gradient=ctx.createLinearGradient(0,0,posterWidth,posterHeight);
 gradient.addColorStop(0,colors.base);gradient.addColorStop(.63,colors.mid);gradient.addColorStop(1,colors.edge);
 ctx.fillStyle=gradient;ctx.fillRect(0,0,posterWidth,posterHeight);
 // Vinyl grooves are deliberately behind the typography, matching the story window.
 ctx.save();ctx.globalAlpha=.62;ctx.strokeStyle=colors.groove;ctx.lineWidth=1.25;
 for(let r=48;r<235;r+=7){ctx.beginPath();ctx.arc(890,26,r,0,Math.PI*2);ctx.stroke()}
 ctx.globalAlpha=.25;ctx.fillStyle=colors.label;ctx.beginPath();ctx.arc(890,26,59,0,Math.PI*2);ctx.fill();
 ctx.restore();

 function font(size:number,bold=false){ctx.font=`${bold?'700':'400'} ${size}px "${bold?'RR Wrapped Display':'RR Wrapped Body'}", Arial, sans-serif`}
 function text(value:string,x:number,y:number,size:number,color=colors.ink,bold=false,max=880,align:CanvasTextAlign='left',minSize=size){
  let s=String(value).replace(/\s+/g,' ').trim(),n=size;
  font(n,bold);while(n>minSize&&ctx.measureText(s).width>max){n-=1;font(n,bold)}
  if(ctx.measureText(s).width>max){
   const chars=Array.from(s);while(chars.length&&ctx.measureText(chars.join('')+'…').width>max)chars.pop();s=chars.join('')+'…';
  }
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(s,x,y);
 }
 function line(y:number){ctx.strokeStyle=colors.line;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(38,y);ctx.lineTo(922,y);ctx.stroke()}
 function label(value:string,x:number,y:number,max=880){text(value.toUpperCase(),x,y,15,colors.muted,true,max)}
 function stats(items:PosterStat[],labelY:number,numberY:number){
  const w=884/items.length;
  for(const [i,item] of items.entries()){
   const x=38+i*w;
   text(item.value.toLocaleString('en-US'),x,numberY,44,colors.accent,true,w-18,'left',23);
   text(item.label,x,labelY,17,colors.ink,false,w-18,'left',14);
  }
 }
 function duration(entry:Recap['fastest'],x:number,y:number,width:number){
  if(!entry){text('Not recorded',x,y,21,colors.ink,true,width);return}
  const words=entry.name.replace(/\s+/g,' ').trim().split(' ');let first='';
  font(20,true);
  while(words.length&&ctx.measureText(first+(first?' ':'')+words[0]).width<=width)first+=(first?' ':'')+words.shift();
  if(!first&&words.length)first=words.shift()!;
  text(first,x,y,20,colors.ink,true,width,'left',17);
  if(words.length)text(words.join(' '),x,y+23,20,colors.ink,true,width,'left',17);
  text(Math.round(entry.days)+' days',x,y+51,18,colors.accent,true,width);
 }

 text('RECORD ROOM',38,35,17,colors.accent,true,400);
 if(sample)text('SAMPLE DATA',922,35,13,colors.muted,true,240,'right');
 text('YOUR YEAR,',38,83,43,colors.ink,true,480,'left',36);
 text('ON RECORD.',38,129,43,colors.ink,true,480,'left',36);
 text(String(data.year),922,130,104,colors.accent,true,400,'right',68);
 line(151);

 label('Records delivered',38,178);
 stats(p.delivered,247,224);
 line(264);
 label('Your workload',38,289);
 stats(p.workload,357,334);
 line(375);

 label('Most frequent client',38,400);
 text(p.client,38,432,28,colors.ink,true,884,'left',18);
 line(449);
 label('Fastest project',38,476,425);
 label('Longest project',500,476,422);
 duration(p.fastest,38,503,425);
 duration(p.longest,500,503,422);

 line(580);
 text('RECORD ROOM',38,610,15,colors.accent,true,420);
 text('YEAR ON RECORD / '+data.year,922,610,14,colors.muted,true,420,'right');
}
