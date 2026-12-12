'use client';
import {writes} from '@/lib/background';
import {useEffect, useRef, useState} from 'react';
import {applyProjectTemplate, templateFromProject, type SavedProjectTemplate} from '@/lib/project-templates';
import {connectProjectTemplateHistory} from '@/lib/project-template-history';
import {newProject, newOverdub, type Project} from '@/lib/projects';

type Draft = Project & {revision: number};
type Item = SavedProjectTemplate & {kind: 'project' | 'overdub'};

export function useProjectTemplates(draft: Draft | null, edit: (project: Draft | null) => void) {
  const original = useRef<Draft | null>(null);
  const navigation = useRef<ReturnType<typeof connectProjectTemplateHistory> | null>(null);
  const [open, setOpen] = useState(false), [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState(''), [selection, select] = useState('');
  const [naming, setNaming] = useState<'rename' | 'copy' | null>(null);
  const [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false), [message, status] = useState('');
  const kind: Item['kind'] = draft?.type === 'Overdub' ? 'overdub' : 'project';
  useEffect(() => {if (!draft) {setOpen(false);original.current = null}}, [draft]);
  useEffect(() => {
    if (!open) return;
    const history = connectProjectTemplateHistory(window, () => {
      if (!original.current) return;
      edit(original.current);original.current = null;setOpen(false);
    });
    navigation.current = history;
    return () => {history.dispose();if (navigation.current === history) navigation.current = null};
  }, [open, edit]);
  async function load() {
    setBusy(true);status('');
    try {
      await writes.wait('template');
      const response = await fetch('/api/project-templates', {cache: 'no-store'});
      if (!response.ok) throw Error('Could not load templates. Open Templates to retry.');
      setItems(((await response.json()) as {items: Item[]}).items);setLoaded(true);
    } catch (error) {status((error as Error).message)} finally {setBusy(false)}
  }
  function begin() {
    if (!draft) return;
    original.current = structuredClone(draft);
    setName('');setNaming(null);select('');status('');setOpen(true);setLoaded(false);
    edit({...draft, id: crypto.randomUUID()});
    void load();
  }
  function done() {navigation.current?.close();edit(original.current);original.current = null;setOpen(false)}
  function choose(value: string) {
    select(value);setName('');setNaming(null);status('');
    const item = items.find(item => item.kind === kind && item.name === value);
    edit(item ? applyProjectTemplate(item.model) : kind === 'overdub' ? newOverdub() : newProject());
  }
  function persist(method:string,body:object){
    writes.enqueue('template',async()=>{
      const response=await fetch('/api/project-templates',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!response.ok)throw Error((await response.json() as {error?:string}).error||'Could not update template.');
    });
  }
  async function save(copy=false){
    if(!draft||busy)return;
    const title=copy?name.trim():selection;
    if(!title)return status('Enter a template name.');
    if(copy&&items.some(t=>t.kind===kind&&t.name===title))return status('Choose a different template name.');
    try{
      const model=templateFromProject(draft);
      persist(copy?'PUT':'PATCH',{kind,name:title,model});
      setItems(old=>[...old.filter(t=>t.kind!==kind||t.name!==title),{kind,name:title,model}].sort((a,b)=>a.name.localeCompare(b.name)));
      select(title);setName('');setNaming(null);status('');
    }catch(e){status((e as Error).message)}
  }
  function beginRename() {setName(selection);setNaming('rename');status('')}
  function beginCopy() {setName('');setNaming('copy');status('')}
  function cancelNaming() {setName('');setNaming(null);status('')}
  async function rename(){
    const title=name.trim();
    if(!selection||busy||!title)return;
    if(title===selection)return cancelNaming();
    if(items.some(t=>t.kind===kind&&t.name===title))return status('Choose a different template name.');
    persist('PATCH',{kind,name:selection,newName:title});
    setItems(old=>old.map(t=>t.kind===kind&&t.name===selection?{...t,name:title}:t).sort((a,b)=>a.name.localeCompare(b.name)));
    select(title);cancelNaming();
  }
  async function remove(){
    if(!selection||!confirm('Delete this template?'))return;
    persist('DELETE',{kind,name:selection});
    setItems(old=>old.filter(t=>t.kind!==kind||t.name!==selection));select('');cancelNaming();
  }
  function apply() {
    if (!draft) return;
    const fresh = applyProjectTemplate(templateFromProject(draft));
    // Keep this form's identity when applying, with fresh stage and song IDs.
    navigation.current?.close();
    edit({...fresh, id: original.current!.id});
    original.current = null;setOpen(false);
  }
  return {open, begin, done, items: items.filter(item => item.kind === kind), name, setName,
    selection, choose, busy, loaded, message, save, remove, apply, naming, beginRename, beginCopy, cancelNaming, rename};
}
