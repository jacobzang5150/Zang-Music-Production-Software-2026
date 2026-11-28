'use client';
import {useEffect,useState} from 'react';
import {createBudget} from '@/lib/budget';
import {readBudgetModel,newBudgetLine,isPianoTuning,type BudgetLine,type BudgetModel} from '@/lib/budget-model';
import TemplatePicker from './template-picker';
import {Trash2} from 'lucide-react';
import {preset} from '@/lib/rr-preset';
const starter=()=>readBudgetModel(createBudget({id:'preset',name:'Current',client:''}));
type Item={name:string;model:BudgetModel};
export default function BudgetPresets({model,change,open,setOpen}:{model:BudgetModel;change:(m:BudgetModel)=>void;open:boolean;setOpen:(open:boolean)=>void}){
 const [dirty,setDirty]=useState(true),[items,setItems]=useState<Item[]>([]),[selection,select]=useState('current'),[name,setName]=useState(''),[draft,edit]=useState(starter),[makeDefault,setDefault]=useState(true),[defaultName,setDefaultName]=useState(''),[message,msg]=useState(''),[busy,wait]=useState(false),[loaded,setLoaded]=useState(false);
 useEffect(()=>{let live=true;async function load(){
  const r=await fetch('/api/templates',{cache:'no-store'});if(!r.ok)throw Error('Could not load templates.');const data=await r.json() as {items:Item[];seen:boolean;defaultName:string};
  if(!live)return;setItems(data.items);setDefaultName(data.defaultName);setLoaded(true);
  if(!data.seen){setOpen(true);const seen=await fetch('/api/templates',{method:'PATCH'});if(!seen.ok&&live)msg('Could not remember your first visit.')}
 }load().catch(e=>{if(live)msg(e.message)});return()=>{live=false}},[setOpen]);
 function choose(key:string){select(key);msg('');const saved=items.find(t=>'saved:'+t.name===key);edit(structuredClone(saved?.model||(key==='project'?preset(model):starter())));setName(saved?.name||'');setDirty(!saved);setDefault(saved?saved.name===defaultName:true)}
 async function save(){const title=name.trim();if(items.some(t=>t.name===title)&&!confirm('Replace this saved template?'))return;
 wait(true);try{const r=await fetch('/api/templates',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:title,model:draft,makeDefault})});if(!r.ok)throw Error(((await r.json()) as {error:string}).error);setItems(old=>[...old.filter(t=>t.name!==title),{name:title,model:preset(draft)}].sort((a,b)=>a.name.localeCompare(b.name)));select('saved:'+title);setDirty(false);if(makeDefault)setDefaultName(title);msg(makeDefault?'Default saved for future projects.':'Template saved.')}catch(e){msg((e as Error).message)}finally{wait(false)}}
 async function action(kind:'default'|'delete',title:string){
  if(busy||(kind==='delete'&&!confirm('Delete “'+title+'”? Existing project budgets will stay unchanged.')))return;
  wait(true);try{const r=await fetch('/api/templates',{method:kind==='delete'?'DELETE':'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:title})});if(!r.ok)throw Error(((await r.json()) as {error?:string}).error||'Could not update templates.');
   if(kind==='delete'){setItems(old=>old.filter(t=>t.name!==title));if(defaultName===title)setDefaultName('');if(selection==='saved:'+title)choose('current');msg('Template deleted.')}
   else{setDefaultName(title);setDefault(selection==='saved:'+title);msg(title?'Default template updated.':'Using the starter budget by default.')}
  }catch(e){msg((e as Error).message)}finally{wait(false)}
 }
 if(!open)return null;
 return <section className="rr-presets rr-template-editor" aria-label="Budget templates"><div className="rr-template-heading"><h3>Templates</h3><button onClick={()=>setOpen(false)}>Done</button></div><p>Choose your usual rates for future projects. Your current budget stays unchanged unless you apply the template.</p><div className="rr-picker-bar"><TemplatePicker names={items.map(t=>t.name)} selection={selection} defaultName={defaultName} busy={!loaded||busy} choose={choose} act={action}/><label><input type="checkbox" disabled={busy} checked={makeDefault} onChange={e=>{if(selection.startsWith('saved:')){void action('default',e.target.checked?selection.slice(6):'')}else setDefault(e.target.checked)}}/> Default for future projects</label></div>
 <div className={'rr-preset-sheet'+(dirty?' unsaved':'')}>{draft.sections.map((s,si)=><div className="budget-section" key={s.id}>
 <div className="budget-section-heading rr-preset-row"><strong>{s.name}</strong><span>Details</span><span>Rate</span><span>Unit</span></div>
 {s.rows.map((r,ri)=>{const update=(patch:Partial<BudgetLine>)=>{setDirty(true);edit(d=>({...d,sections:d.sections.map((v,i)=>i!==si?v:{...v,rows:v.rows.map((row,j)=>j===ri?{...row,...patch}:row)})}))};return <div className="rr-preset-row" key={r.id}><input aria-label={s.name+' category'} value={r.name} maxLength={200} placeholder="Category" onChange={e=>update({name:e.target.value,...(r.unit==='tuning'&&!isPianoTuning(e.target.value)?{unit:'hour' as const}:{})})}/><input aria-label={r.name+' details'} placeholder="Details" maxLength={300} value={r.details} onChange={e=>update({details:e.target.value})}/><input type="number" min={0} max={1e9} step="any" placeholder="0" aria-label={s.name+' '+r.name+' rate'} value={r.rate??''} onChange={e=>update({rate:e.target.value===''?null:Math.min(1e9,Math.max(0,Number(e.target.value)))})}/><select aria-label={r.name+' rate unit'} value={r.unit} onChange={e=>update({unit:e.target.value as BudgetLine['unit']})}>{(['hour','song','day','session','tuning'] as const).filter(u=>u!=='tuning'||isPianoTuning(r.name)).map(u=><option key={u} value={u}>per {u}</option>)}</select></div>})}
 <button className="budget-text-button" disabled={s.rows.length>=500} onClick={()=>{setDirty(true);edit(d=>({...d,sections:d.sections.map((v,i)=>i===si?{...v,rows:[...v.rows,newBudgetLine()]}:v)}))}}>+ Add category</button></div>)}</div>
 <label>Template name<input maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="My studio rates"/></label><div className="rr-template-footer"><button disabled={busy||!loaded||!name.trim()} onClick={save}>Save template</button><button disabled={busy||!loaded} onClick={()=>{if(confirm('Replace this budget’s expense rows and quantities?')){change({...model,sections:structuredClone(draft.sections)});msg('Applied to this budget.')}}}>Apply to this budget</button><button type="button" className="rr-template-trash" aria-label="Delete selected template" title="Delete selected template" disabled={busy||!selection.startsWith('saved:')} onClick={()=>void action('delete',selection.slice(6))}><Trash2 size={17}/></button></div><small role="status">{message}</small></section>
}
