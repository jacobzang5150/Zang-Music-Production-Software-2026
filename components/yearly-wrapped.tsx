"use client";
import {useEffect,useRef,useState} from 'react';
import {firstAutomaticRecapYear,latestReleasedRecapYear,type Recap} from '@/lib/year-recap';
import YearRecap from './year-recap';

export default function YearlyWrapped({enabled}:{enabled:boolean}){
 const attemptedYear=useRef<number|null>(null),inFlight=useRef(false);
 const [recap,setRecap]=useState<Recap|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  async function check(){
   if(inFlight.current||document.visibilityState!=='visible'||document.querySelector('dialog[open], .overlay'))return;
   const tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
   const year=latestReleasedRecapYear(new Date(),tz);
   if(year<firstAutomaticRecapYear||attemptedYear.current===year)return;
   inFlight.current=true;
   try{
    const response=await fetch('/api/recap',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({tz})});
    if(!response.ok)return;
    const data=await response.json() as {recap:Recap|null};
    attemptedYear.current=year;
    if(data.recap)setRecap(data.recap);
   }catch{/* Try again quietly on the next check. */}
   finally{inFlight.current=false;}
  }
  void check();
  const timer=setInterval(()=>void check(),30000);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('focus',check);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check)};
 },[enabled]);
 return enabled&&recap?<YearRecap key={recap.year} year={recap.year} initialData={recap} close={()=>setRecap(null)}/>:null;
}
