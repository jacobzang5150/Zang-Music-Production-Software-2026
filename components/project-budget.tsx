'use client';
import {recordUsage} from '@/lib/usage-browser';
import dynamic from 'next/dynamic';
import {useState} from 'react';
import {Sheet as SheetIcon} from 'lucide-react';
const BudgetWindow=dynamic(()=>import('./budget-window'),{ssr:false,loading:()=> <div className="budget-opening" role="status">Opening budget…</div>});
export default function ProjectBudget({project}:{project:{id:string;client:string;name:string}}){
 const [open,setOpen]=useState(false),[file,setFile]=useState<File|null>(null),[over,setOver]=useState(false);
 return <><button type="button" className="budget-button" title="Open budget" aria-label="Open project budget" onClick={()=>{recordUsage('budget');setOpen(true)}}><SheetIcon size={21}/></button>{open&&<BudgetWindow project={project} importFile={file} onClose={()=>{setOpen(false);setFile(null)}}/>}</>;
}
