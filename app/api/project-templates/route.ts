import {z} from 'zod';
import {getChatGPTUser} from '../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
import {projectTemplateSchema} from '@/lib/project-templates';

const key = z.object({name: z.string().trim().min(1).max(80), kind: z.enum(['project', 'overdub'])});
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, {status: 401});
  const {data, error} = await (await serverAuth()).from('rr_project_templates')
    .select('name,kind,model').eq('owner', user.id).order('name');
  return error ? Response.json({error: 'Could not load templates.'}, {status: 503})
    : Response.json({items: data}, {headers: {'Cache-Control': 'no-store'}});
}
export async function PUT(req: Request) {return write(req, false)}
export async function PATCH(req: Request) {return write(req, true)}
async function write(req: Request, update: boolean) {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, {status: 401});
  const raw = await req.json().catch(() => null);
  if (update && raw && typeof raw === 'object' && 'newName' in raw) {
    const renamed = key.extend({newName: z.string().trim().min(1).max(80)}).safeParse(raw);
    if (!renamed.success) return Response.json({error: 'Enter a template name between 1 and 80 characters.'}, {status: 400});
    const {name, kind, newName} = renamed.data;
    const {data, error} = await (await serverAuth()).from('rr_project_templates').update({name: newName})
      .eq('owner', user.id).eq('kind', kind).eq('name', name).select('name');
    if (error) return Response.json({error: error.code === '23505' ? 'That template name is already in use.' : 'Could not rename template.'}, {status: error.code === '23505' ? 409 : 503});
    return data?.length ? Response.json({ok: true}) : Response.json({error: 'This template was deleted. Save as a new template.'}, {status: 404});
  }
  const input = key.extend({model: projectTemplateSchema}).safeParse(raw);
  if (!input.success) return Response.json({error: input.error.issues[0].message}, {status: 400});
  const {name, kind, model} = input.data;
  if ((model.type === 'Overdub') !== (kind === 'overdub')) return new Response(null, {status: 400});
  if (update) {
    const {data, error} = await (await serverAuth()).from('rr_project_templates').update({model})
      .eq('owner', user.id).eq('kind', kind).eq('name', name).select('name');
    if (error) return Response.json({error: 'Could not save template.'}, {status: 503});
    return data?.length ? Response.json({ok: true}) : Response.json({error: 'Template was deleted. Use Save as to create a new one.'}, {status: 404});
  }
  // Save as creates a separate template and reports duplicate names.
  const {error} = await (await serverAuth()).from('rr_project_templates').insert({owner: user.id, name, kind, model});
  return error ? Response.json({error: error.code === '23505' ? 'That template name is already in use.' : 'Could not save template.'}, {status: error.code === '23505' ? 409 : 503})
    : Response.json({ok: true});
}
export async function DELETE(req: Request) {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, {status: 401});
  const input = key.safeParse(await req.json().catch(() => null));
  if (!input.success) return new Response(null, {status: 400});
  const {error} = await (await serverAuth()).from('rr_project_templates').delete()
    .eq('owner', user.id).eq('name', input.data.name).eq('kind', input.data.kind);
  return error ? Response.json({error: 'Could not delete template.'}, {status: 503}) : Response.json({ok: true});
}
