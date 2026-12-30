'use client';
import {useState} from 'react';
import YearRecap,{type Recap} from '@/components/year-recap';
const sample:Recap={year:2026,counts:{Single:24,EP:6,LP:3,Overdub:18},topClient:'Alex Morgan — 8 projects',fastest:{name:'Alex Morgan — Midnight Drive',days:4},longest:{name:'River & Pine — The Long Way Home',days:112},unknownDuration:0,method:'Illustrative sample only. In your real recap, project counts use the delivery date. Duration measures recorded project creation to delivery.'};
export default function Preview(){const [open,setOpen]=useState(true);return <main style={{minHeight:'100dvh',display:'grid',placeItems:'center',background:'#100d12',color:'#f2f0f1'}}><div style={{textAlign:'center'}}><p>RECORD ROOM / SAMPLE RECAP</p><h1>Your year, on record.</h1><p>Fictional studio data · No account required</p><button className="primary" onClick={()=>setOpen(true)}>Replay recap</button></div>{open&&<YearRecap year={2026} sample={sample} close={()=>setOpen(false)}/>}</main>}
