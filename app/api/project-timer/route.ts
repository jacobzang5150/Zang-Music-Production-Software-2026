import {z} from 'zod';
import {getChatGPTUser} from '../../chatgpt-auth';

const integer = z.number().int().nonnegative().safe();
const command = z.object({
  account: z.string(),
  id: z.string().min(1).max(80),
  version: integer,
  timer: z.object({elapsedMs: integer, startedAt: integer.nullable()}),
});

export async function PUT(req: Request) {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, {status: 401});
  const input = command.safeParse(await req.json().catch(() => null));
  if (!input.success) return new Response(null, {status: 400});
  const {account, id, version, timer} = input.data;
  if (account !== user.email.toLowerCase()) return new Response(null, {status: 403});
  const key = process.env.SUPABASE_SECRET_KEY!;
  const headers: Record<string, string> = {apikey: key, 'Content-Type': 'application/json'};
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  const filter = new URLSearchParams({owner: 'eq.' + user.userId, id: 'eq.' + id, timer_version: 'lt.' + version});
  const saved = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/studio_projects?' + filter, {
    method: 'PATCH', headers, body: JSON.stringify({timer_state: timer, timer_version: version}),
  });
  return new Response(null, {status: saved.ok ? 204 : 503});
}
