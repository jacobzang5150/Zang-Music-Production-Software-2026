'use client';
import {writes} from '@/lib/background';
import {useEffect,useState} from 'react';
import {createBudget} from '@/lib/budget';
import {readBudgetModel,setBudgetDropdown,newBudgetLine,isPianoTuning,type BudgetLine,type BudgetModel} from '@/lib/budget-model';
import TemplatePicker from './template-picker';
import {Trash2,MoreHorizontal,GripVertical} from 'lucide-react';
import {preset,templateSignature} from '@/lib/rr-preset';
const starter=()=>readBudgetModel(createBudget({id:'preset',name:'Generic',client:''}));
type Item={name:string;model:BudgetModel};
export default function BudgetPresets({model,change,open,setOpen}:{model:BudgetModel;change:(m:BudgetModel)=>void;open:boolean;setOpen:(open:boolean)=>void}){
 const [drag,setDrag]=useState<{s:number;r:number}|null>(null);
 const [dirty,setDirty]=useState(true),[items,setItems]=useState<Item[]>([]),[selection,select]=useState('generic'),[name,setName]=useState(''),[draft,edit]=useState(starter),[override,setOverride]=useState<boolean|null>(null),[checkpoint,setCheckpoint]=useState<BudgetModel|null>(null),[copying,setCopying]=useState(false),[defaultName,setDefaultName]=useState(''),[message,msg]=useState(''),[loaded,setLoaded]=useState(false),busy=!loaded;
 const matches=!!checkpoint&&templateSignature(draft)===templateSignature(checkpoint),makeDefault=override??matches;
 useEffect(()=>{let live=true;setLoaded(false);setCopying(false);setName('');select('generic');setOverride(null);edit(starter());setDirty(true);msg('');
  async function load(){
   await writes.wait('budget templates');
   const r=await fetch('/api/templates',{cache:'no-store'});if(!r.ok)throw Error('Could not load templates.');const data=await r.json() as {items:Item[];seen:boolean;defaultName:string;defaultModel:BudgetModel|null};
   if(!live)return;setItems(data.items);setDefaultName(data.defaultName);setCheckpoint(data.defaultModel);const generic=data.items.find(t=>t.name==='Generic');edit(generic?structuredClone(generic.model):starter());setDirty(!generic);setLoaded(true);
   if(!data.seen){if(!open)setOpen(true);await fetch('/api/templates',{method:'PATCH'})}
  }load().catch(e=>{if(live)msg(e.message)});return()=>{live=false}
 },[open,setOpen]);
 function choose(key:string){select(key);msg('');setCopying(false);setName('');setOverride(null);const saved=items.find(t=>key==='saved:'+t.name||(key==='generic'&&t.name==='Generic'));edit(structuredClone(saved?.model||(key==='current'?preset(model):starter())));setDirty(!saved)}
 async function save(copy:boolean){const title=copy?name.trim():selection==='generic'?'Generic':selection.slice(6);if(!title)return;
  if(copy&&items.some(t=>t.name===title))return msg('Choose a different template name.');
  try{const next=preset(draft);
  writes.enqueue('budget templates',async()=>{
   const r=await fetch('/api/templates',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:title,model:next,copy,makeDefault,clear:!copy&&override===false&&matches})});
   if(!r.ok)throw Error(((await r.json()) as {error:string}).error);
  });
  setItems(old=>[...old.filter(t=>t.name!==title),{name:title,model:next}].sort((a,b)=>a.name.localeCompare(b.name)));select(title==='Generic'?'generic':'saved:'+title);setDirty(false);setCopying(false);setName('');if(makeDefault){setDefaultName(title);setCheckpoint(next)}else if(!copy&&override===false&&matches&&defaultName===title){setDefaultName('');setCheckpoint(null)}setOverride(null);msg('')}catch(e){msg((e as Error).message)}
 }
 async function action(kind:'default'|'delete',title:string){
  if(busy||(kind==='delete'&&!confirm('Delete “'+title+'”? Existing project budgets will stay unchanged.')))return;
  writes.enqueue('budget templates',async()=>{const r=await fetch('/api/templates',{method:kind==='delete'?'DELETE':'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:title})});if(!r.ok)throw Error(((await r.json()) as {error?:string}).error||'Could not update templates.');
  });
   if(kind==='delete'){setItems(old=>old.filter(t=>t.name!==title));if(defaultName===title){setDefaultName('');setCheckpoint(null)}if(selection==='saved:'+title)choose('generic');msg('Template deleted.')}
   else{setDefaultName(title);setCheckpoint(items.find(item=>item.name===title)?.model??null);setOverride(null);msg(title?'Default template updated.':'Using the starter budget by default.')}
 }
 function rows(si:number,fn:(r:BudgetLine[])=>BudgetLine[]){setDirty(true);setOverride(null);edit(d=>({...d,sections:d.sections.map((s,i)=>i===si?{...s,rows:fn(s.rows)}:s)}))}
 if(!open)return null;
 if(!loaded)return <section className="rr-presets" role="status">{message||'Opening templates…'}</section>;
 return <section className="rr-presets rr-template-editor" aria-label="Budget templates"><div className="rr-template-heading"><h3>Templates</h3><button onClick={()=>setOpen(false)}>Done</button></div><p>Choose your usual rates for future projects. Your current budget stays unchanged unless you apply the template.</p><div className="rr-picker-bar"><TemplatePicker names={items.filter(t=>t.name!=='Generic').map(t=>t.name)} selection={selection} defaultName={defaultName} busy={!loaded||busy} choose={choose} act={action}/><label><input type="checkbox" disabled={busy||!loaded} checked={makeDefault} onChange={e=>setOverride(e.target.checked)}/> Default for future projects</label></div>
 <div className={'rr-preset-sheet'+(dirty?' unsaved':'')}>{draft.sections.map((s,si)=><div className="budget-section" key={s.id}>
 <div className="budget-section-heading rr-preset-row"><span aria-hidden="true"/><strong>{s.name}</strong><span>Details</span><span>Rate</span><span>Unit</span></div>
 {s.rows.map((r,ri)=>{const update=(patch:Partial<BudgetLine>)=>{setDirty(true);setOverride(null);edit(d=>({...d,sections:d.sections.map((v,i)=>i!==si?v:{...v,rows:v.rows.map((row,j)=>j===ri?{...row,...patch}:row)})}))};return <div className={'rr-preset-row'+(r.parentId?' rr-template-child':'')} key={r.id} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!drag||drag.s!==si)return;rows(si,list=>{const source=list[drag.r],moving=list.filter(x=>x.id===source.id||x.parentId===source.id),rest=list.filter(x=>!moving.includes(x));const target=rest.findIndex(x=>x.id===r.id);if(target<0)return list;rest.splice(target,0,...moving);return rest})}}><button type="button" className="budget-row-grip" aria-label={"Reorder "+r.name} title="Drag to reorder" draggable onDragStart={e=>{setDrag({s:si,r:ri});const row=e.currentTarget.parentElement!;e.dataTransfer.setData('text/plain',r.id);e.dataTransfer.setDragImage(row,12,row.offsetHeight/2);row.style.opacity='.5'}} onDragEnd={e=>{setDrag(null);e.currentTarget.parentElement!.style.opacity=''}}><GripVertical size={15}/></button><input aria-label={s.name+' category'} value={r.name} maxLength={200} placeholder="Category" onChange={e=>update({name:e.target.value,...(r.unit==='tuning'&&!isPianoTuning(e.target.value)?{unit:'hour' as const}:{})})}/><input aria-label={r.name+' details'} placeholder="Details" maxLength={300} value={r.details} onChange={e=>update({details:e.target.value})}/><input type="number" min={0} max={1e9} step="any" placeholder="0" aria-label={s.name+' '+r.name+' rate'} value={r.rate??''} onChange={e=>update({rate:e.target.value===''?null:Math.min(1e9,Math.max(0,Number(e.target.value)))})}/><select aria-label={r.name+' rate unit'} value={r.unit} onChange={e=>update({unit:e.target.value as BudgetLine['unit']})}>{(['hour','song','day','session','tuning'] as const).filter(u=>u!=='tuning'||isPianoTuning(r.name)).map(u=><option key={u} value={u}>per {u}</option>)}</select><details className="budget-category-options"><summary aria-label={'Options for '+r.name}><MoreHorizontal size={18}/></summary><div className="budget-category-menu" onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}><button onClick={()=>rows(si,list=>setBudgetDropdown(list,r.id,!r.dropdown))}>{r.dropdown?'Remove dropdown':'Add dropdown'}</button>{r.dropdown&&<button onClick={()=>rows(si,list=>{const next=[...list];next.splice(ri+1,0,{...newBudgetLine(),parentId:r.id,name:r.name,unit:r.unit});return next})}>Add subcategory</button>}<button onClick={()=>rows(si,list=>list.filter(x=>x.id!==r.id&&x.parentId!==r.id))}>Delete row</button></div></details></div>})}
 <button className="budget-text-button" disabled={s.rows.length>=500} onClick={()=>{setDirty(true);setOverride(null);edit(d=>({...d,sections:d.sections.map((v,i)=>i===si?{...v,rows:[...v.rows,newBudgetLine()]}:v)}))}}>+ Add category</button></div>)}</div>
 {copying&&<form onSubmit={e=>{e.preventDefault();void save(true)}}><label>New template name<input autoFocus required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="My studio rates"/></label><button disabled={busy||!name.trim()}>Save copy</button><button type="button" disabled={busy} onClick={()=>setCopying(false)}>Cancel</button></form>}<div className="rr-template-footer"><button disabled={busy||!loaded||copying} onClick={()=>selection==='current'?setCopying(true):void save(false)}>Save</button><button disabled={busy||!loaded||copying} onClick={()=>{setName('');setCopying(true)}}>Save as</button><button disabled={busy||!loaded} onClick={()=>{if(confirm('Replace this budget’s expense rows and quantities?')){change({...model,sections:structuredClone(draft.sections)});msg('Applied to this budget.')}}}>Apply to this budget</button><button type="button" className="rr-template-trash" aria-label="Delete selected template" title="Delete selected template" disabled={busy||!selection.startsWith('saved:')} onClick={()=>void action('delete',selection.slice(6))}><Trash2 size={17}/></button></div><small role="status">{message}</small></section>
}
