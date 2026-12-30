'use client';
import {useEffect,useRef,useState} from 'react';
import {writes} from '@/lib/background';
import './yearly-wrapped.css';
import {recapSlides,type Recap} from '@/lib/year-recap';
import {renderRecapPoster,recapPosterDescription,posterWidth,posterHeight,posterScale} from '@/lib/recap-poster';
export type {Recap} from '@/lib/year-recap';
export default function YearRecap({year,close,sample,initialData}:{year:number;close:()=>void;sample?:Recap;initialData?:Recap}){
 const [data,set]=useState<Recap|null>(sample||initialData||null),[error,err]=useState(''),[slide,step]=useState(0);
 useEffect(()=>{
  if(sample||initialData){set(sample||initialData||null);return}
  let live=true;const controller=new AbortController();
  async function load(){
   try{
    await writes.drain('project:');
    if(!live)return;
    const r=await fetch('/api/recap',{method:'POST',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({tz:Intl.DateTimeFormat().resolvedOptions().timeZone,manual:true})});
    const result=await r.json() as {recap?:Recap;error?:string};
    if(!r.ok||!result.recap)throw Error(result.error||'Could not load your recap. Reopen it to retry.');
    if(live)set(result.recap);
   }catch(e){if(live)err((e as Error).message||'Could not load your recap. Reopen it to retry.')}
  }
  void load();return()=>{live=false;controller.abort()};
 },[year,sample,initialData]);
 const closeButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;closeButton.current?.focus();return()=>previous?.focus()},[]);
 const slides=data?recapSlides(data):[];
 const finalSlide=!!data&&slide===slides.length-1;
 const posterRef=useRef<HTMLCanvasElement>(null);
 const [posterReady,setPosterReady]=useState(false),[downloading,setDownloading]=useState(false);
 useEffect(()=>{
  if(!finalSlide||!data||!posterRef.current){setPosterReady(false);return}
  let live=true;setPosterReady(false);
  renderRecapPoster(posterRef.current,data,!!sample).then(()=>{if(live)setPosterReady(true)}).catch(()=>{if(live)err('Could not create the recap card. Reopen it to retry.')});
  return()=>{live=false};
 },[finalSlide,data,sample]);
 async function download(){if(!data||!posterRef.current||!posterReady||downloading)return;setDownloading(true);try{
 const {exportRecapCard}=await import('@/lib/recap-card');const bytes=await exportRecapCard(data,!!sample,posterRef.current);
 const blob=new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Record Room '+year+' Recap.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }catch{err('Could not download the recap. Please retry.')}finally{setDownloading(false)}}
 return <div className="overlay"><section className="rr-recap rr-recap-motion" role="dialog" aria-modal="true" aria-label="Year in Record Room" onKeyDown={e=>{if(e.key==='ArrowRight'&&slides.length)step(i=>Math.min(slides.length-1,i+1));if(e.key==='ArrowLeft')step(i=>Math.max(0,i-1));if(e.key==='Escape')close()}}>
 <div className="recap-glow"/><div className="recap-record" aria-hidden="true"><i/></div><button ref={closeButton} className="recap-dismiss" onClick={close} aria-label="Close recap">×</button>
 <div className="recap-brand">RECORD ROOM <span>YEAR ON RECORD / {year}</span></div>{error&&<p role="alert">{error}</p>}
 {data?<><div className="recap-segments" aria-label={'Slide '+(slide+1)+' of '+slides.length}>{slides.map((_,i)=><button key={i} aria-label={'Go to slide '+(i+1)} aria-current={i===slide?'step':undefined} className={i<=slide?'filled':''} onClick={()=>step(i)}/>)}</div>
 <div key={slide} className={'recap-story'+(slide===0?' story-0':'')+(finalSlide?' recap-story--poster':'')}><small>{sample?'SAMPLE DATA / ':''}SIDE {String(slide+1).padStart(2,'0')}</small>{!finalSlide&&<h2>{slides[slide][0]}</h2>}{slide===1?<div className="recap-counts">{['Single','EP','LP','Overdub'].map((type,i)=><div key={type} style={{animationDelay:i*100+'ms'}}><strong>{data.counts[type]}</strong><span>{type==='Single'?'Singles':type==='Overdub'?'Overdubs':type+'s'}</span></div>)}</div>:slide===2?<div className="recap-counts recap-workload">{[[data.workload.projects,'Projects'],[data.workload.songs,'Song entries'],[data.workload.checkoffs,'Stage checkoffs']].map(([n,label],i)=><div key={label} style={{animationDelay:i*100+'ms'}}><strong>{n}</strong><span>{label}</span></div>)}</div>:finalSlide?<div className="recap-poster-frame" aria-busy={!posterReady}><canvas ref={posterRef} width={posterWidth*posterScale} height={posterHeight*posterScale} role="img" aria-label={recapPosterDescription(data)} className={posterReady?'recap-poster-ready':''}/>{!posterReady&&<span className="recap-poster-loading">Preparing your recap…</span>}</div>:<p className="recap-value">{slides[slide][1]}</p>}</div>
 <nav className="recap-nav" aria-label="Recap navigation"><button disabled={!slide} onClick={()=>step(slide-1)}>← Back</button><span>{String(slide+1).padStart(2,'0')} / {String(slides.length).padStart(2,'0')}</span>{slide<slides.length-1?<button className="recap-next" onClick={()=>step(slide+1)}>Next →</button>:<button className="recap-next" onClick={download} disabled={!posterReady||downloading}>{downloading?'Downloading…':'Download PDF ↓'}</button>}</nav></>:!error&&<p>Opening your year…</p>}</section></div>
}
