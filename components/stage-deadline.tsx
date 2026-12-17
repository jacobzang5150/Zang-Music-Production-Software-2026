'use client';
import {useRef,useState} from 'react';
import {Clock3,Ellipsis} from 'lucide-react';
import {localStageDeadline} from '@/lib/stage-deadlines';
import './stage-options.css';
import SessionDatePicker from './session-date-picker';
export default function StageDeadline({name,value,disabled,onChange,onAdd,canAdd}:{onAdd?:()=>void;canAdd?:boolean;name:string;value?:string;disabled?:boolean;onChange:(value:string|undefined)=>void}){
 const title=onAdd?'Stage deadline':'Substage deadline';
 const [open,setOpen]=useState(false),[date,setDate]=useState(''),[time,setTime]=useState('17:00');
 const [menu,setMenu]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null);
 function close(){setOpen(false);requestAnimationFrame(()=>trigger.current?.focus())}
 function edit(){const local=localStageDeadline(value);setDate(local.slice(0,10));setTime(local.slice(11,16)||'17:00');setOpen(true)}
 function save(){const deadline=new Date(`${date}T${time}`);if(!date||!time||!Number.isFinite(deadline.getTime()))return;onChange(deadline.toISOString());close()}
 return <div className="stage-options" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu(false)}} onKeyDown={e=>{if(menu&&e.key==='Escape'){e.stopPropagation();setMenu(false);trigger.current?.focus()}}}>
  <button ref={trigger} type="button" className={'stage-options-trigger'+(value?' has-deadline':'')} aria-label={(onAdd?'Options for ':'Deadline for ')+name} title={value?new Date(value).toLocaleString():title} aria-expanded={menu} disabled={disabled} onClick={()=>onAdd?setMenu(!menu):edit()}>{onAdd?<Ellipsis size={20}/>:<Clock3 size={18}/>}</button>
  {menu&&<div className="stage-option-list">
   <button type="button" onClick={()=>{setMenu(false);edit()}}>Stage deadline</button>
   <button type="button" disabled={!canAdd} onClick={()=>{setMenu(false);onAdd?.()}}>Add substage</button>
  </div>}
  {open&&<SessionDatePicker title={title} subtitle={name} value={date} onSelect={setDate} onClose={close} footer={<div className="stage-deadline-controls">
   {date&&<div className="stage-deadline-selection"><span>{new Date(date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</span></div>}
   <label className="stage-deadline-time"><span><Clock3 size={16}/>Due at</span><input type="time" aria-label="Deadline time" value={time} onInput={e=>setTime(e.currentTarget.value)} required/></label>
   <div className="stage-deadline-actions">{value&&<button type="button" className="deadline-remove" disabled={disabled} onClick={()=>{onChange(undefined);close()}}>Remove</button>}<button type="button" onClick={close}>Cancel</button><button type="button" className="deadline-save" disabled={!date||!time||disabled} onClick={save}>Save deadline</button></div>
  </div>}/>}
 </div>;
}
