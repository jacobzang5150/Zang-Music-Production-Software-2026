'use client';
import {useEffect,useState} from 'react';
export type Recap={year:number;counts:Record<string,number>;topClient:string;fees:number;topPaying:string;fastest:{name:string;days:number}|null;longest:{name:string;days:number}|null;missing:number;unknownDuration:number;method:string};
export default function YearRecap({year,close,sample}:{year:number;close:()=>void;sample?:Recap}){
 const [data,set]=useState<Recap|null>(sample||null),[error,err]=useState(''),[slide,step]=useState(0);
 useEffect(()=>{if(sample){set(sample);return}fetch('/api/recap?year='+year+'&tz='+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone),{cache:'no-store'}).then(async r=>{const d=await r.json() as Recap&{error?:string};if(!r.ok)throw Error(d.error);set(d)}).catch(e=>err(e.message))},[year,sample]);
 const money=(n:number)=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(n);
 const duration=(d:Recap['fastest'])=>d?d.name+' · '+Math.round(d.days)+' days':'No recorded start dates';
 const slides=data?[['Your year in Record Room',String(year)],['Records delivered',data.counts.Single+' singles · '+data.counts.EP+' EPs · '+data.counts.LP+' LPs · '+data.counts.Overdub+' overdubs'],['Your most frequent client',data.topClient],['Your production income',money(data.fees)],['Your highest-paying client',data.topPaying],['Your fastest project',duration(data.fastest)],['Your longest project',duration(data.longest)],['Behind the numbers',data.method+' '+data.missing+' paid projects without invoices; '+data.unknownDuration+' projects without usable start dates.']]:[];
 async function download(){if(!data)return;try{
 const {exportRecapCard}=await import('@/lib/recap-card');const bytes=await exportRecapCard(data,!!sample);
 const blob=new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Record Room '+year+' Recap.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }catch{err('Could not download the recap. Please retry.')}}
 return <div className="overlay"><section className="rr-recap rr-recap-motion" role="dialog" aria-modal="true" aria-label="Year in Record Room" onKeyDown={e=>{if(e.key==='ArrowRight')step(i=>Math.min(slides.length-1,i+1));if(e.key==='ArrowLeft')step(i=>Math.max(0,i-1));if(e.key==='Escape')close()}}>
 <div className="recap-glow"/><div className="recap-record" aria-hidden="true"><i/></div><button className="recap-dismiss" onClick={close} aria-label="Close recap">×</button>
 <div className="recap-brand">RECORD ROOM <span>YEAR ON RECORD / {year}</span></div>{error&&<p role="alert">{error}</p>}
 {data?<><div className="recap-segments" aria-label={'Slide '+(slide+1)+' of '+slides.length}>{slides.map((_,i)=><button key={i} aria-label={'Go to slide '+(i+1)} aria-current={i===slide?'step':undefined} className={i<=slide?'filled':''} onClick={()=>step(i)}/>)}</div>
 <div key={slide} className={'recap-story story-'+slide}><small>{sample?'SAMPLE DATA / ':''}SIDE {String(slide+1).padStart(2,'0')}</small><h2>{slides[slide][0]}</h2>{slide===1?<div className="recap-counts">{['Single','EP','LP','Overdub'].map((type,i)=><div key={type} style={{animationDelay:i*100+'ms'}}><strong>{data.counts[type]}</strong><span>{type==='Single'?'Singles':type==='Overdub'?'Overdubs':type+'s'}</span></div>)}</div>:<p className={'recap-value'+(slide===7?' recap-method':'')}>{slides[slide][1]}</p>}{slide===3&&<span className="recap-caption">YOUR CRAFT. YOUR INCOME. REIMBURSEMENTS EXCLUDED.</span>}</div>
 <nav className="recap-nav" aria-label="Recap navigation"><button disabled={!slide} onClick={()=>step(slide-1)}>← Back</button><span>{String(slide+1).padStart(2,'0')} / {String(slides.length).padStart(2,'0')}</span>{slide<slides.length-1?<button className="recap-next" onClick={()=>step(slide+1)}>Next →</button>:<button className="recap-next" onClick={download}>Download PDF ↓</button>}</nav></>:<p>Opening your year…</p>}</section></div>
}
