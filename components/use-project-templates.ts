'use client';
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
  async function save(copy = false) {
    if (!draft || busy) return;
    setBusy(true);status('');
    try {
      const model = templateFromProject(draft), title = copy ? name.trim() : selection;
      if (!title) throw Error('Enter a template name.');
      const response = await fetch('/api/project-templates', {method: copy ? 'PUT' : 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({kind, name: title, model})});
      const result = await response.json() as {error?: string};
      if (!response.ok) throw Error(result.error || 'Could not save template.');
      setItems(old => [...old.filter(item => item.kind !== kind || item.name !== title), {kind, name: title, model}].sort((a, b) => a.name.localeCompare(b.name)));
      select(title);setName('');setNaming(null);status('Template saved.');
    } catch (error) {status((error as Error).message)} finally {setBusy(false)}
  }
  function beginRename() {setName(selection);setNaming('rename');status('')}
  function beginCopy() {setName('');setNaming('copy');status('')}
  function cancelNaming() {setName('');setNaming(null);status('')}
  async function rename() {
    if (!selection || busy) return;
    const title = name.trim();
    if (!title) {status('Enter a template name.');return}
    setBusy(true);status('');
    try {
      const response = await fetch('/api/project-templates', {method: 'PATCH', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({kind, name: selection, newName: title})});
      const result = await response.json() as {error?: string};
      if (!response.ok) throw Error(result.error || 'Could not rename template.');
      setItems(old => old.map(item => item.kind === kind && item.name === selection ? {...item, name: title} : item).sort((a,b) => a.name.localeCompare(b.name)));
      select(title);setName('');setNaming(null);status('Template renamed.');
    } catch (error) {status((error as Error).message)} finally {setBusy(false)}
  }
  async function remove() {
    if (!selection || !confirm('Delete this template?')) return;
    setBusy(true);status('');
    try {
      const response = await fetch('/api/project-templates', {method: 'DELETE', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({kind, name: selection})});
      if (!response.ok) throw Error('Could not delete template.');
      setItems(old => old.filter(item => item.kind !== kind || item.name !== selection));
      select('');setNaming(null);setName('');status('Template deleted.');
    } catch (error) {status((error as Error).message)} finally {setBusy(false)}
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
