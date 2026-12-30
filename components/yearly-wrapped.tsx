"use client";
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Sparkles} from 'lucide-react';
import {availableRecapYear,type Recap} from '@/lib/year-recap';
import {writes} from '@/lib/background';
import YearRecap from './year-recap';

const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
type Popup={year:number;data?:Recap};

export default function YearlyWrapped({enabled,autoEnabled}:{enabled:boolean;autoEnabled:boolean}){
 const attemptedYear=useRef<number|null>(null),inFlight=useRef(false),manualGeneration=useRef(0);
 const [year,setYear]=useState<number|null>(null),[popup,setPopup]=useState<Popup|null>(null);
 useEffect(()=>{
  const update=()=>setYear(availableRecapYear(new Date(),zone()));
  update();const timer=setInterval(update,15000);
  document.addEventListener('visibilitychange',update);window.addEventListener('focus',update);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update)};
 },[]);
 useEffect(()=>{
  if(!enabled||!autoEnabled||year===null)return;
  async function check(){
   if(inFlight.current||document.visibilityState!=='visible'||document.querySelector('dialog[open], .overlay'))return;
   const current=availableRecapYear(new Date(),zone());
   if(current===null||attemptedYear.current===current)return;
   inFlight.current=true;const generation=manualGeneration.current;
   try{
    await writes.drain('project:');
    if(attemptedYear.current===current||generation!==manualGeneration.current||availableRecapYear(new Date(),zone())!==current)return;
    const response=await fetch('/api/recap',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({tz:zone()})});
    if(!response.ok)return;
    const data=await response.json() as {recap:Recap|null};
    attemptedYear.current=current;
    if(data.recap&&generation===manualGeneration.current)setPopup({year:data.recap.year,data:data.recap});
   }catch{/* Try again quietly on the next check. */}
   finally{inFlight.current=false;}
  }
  void check();
  const timer=setInterval(()=>void check(),30000);
  document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check)};
 },[enabled,autoEnabled,year]);
 function open(){
  const current=availableRecapYear(new Date(),zone());
  if(current===null){setYear(null);return}
  manualGeneration.current++;attemptedYear.current=current;setPopup({year:current});
 }
 if(!enabled||year===null)return null;
 return <><button type="button" className="history-trigger yearly-wrapped-trigger" onClick={open} aria-label="Yearly Wrapped" title="Yearly Wrapped" aria-haspopup="dialog"><Sparkles size={18}/><span>Yearly Wrapped</span></button>
 {popup?.year===year&&createPortal(<YearRecap year={year} initialData={popup.data} close={()=>setPopup(null)}/>,document.body)}</>;
}
