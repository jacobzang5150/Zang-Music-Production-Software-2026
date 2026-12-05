import {getChatGPTUser} from '../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
import {currentRelease, releaseVersion} from '@/lib/releases';

export async function POST() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({error: 'Sign in to view updates.'}, {status: 401});
  const version = releaseVersion();
  // The unique key makes claiming a notice atomic across tabs and devices.
  const {data, error} = await (await serverAuth()).from('rr_release_views').upsert(
    {owner: user.id, release: version}, {onConflict: 'owner,release', ignoreDuplicates: true},
  ).select('release');
  if (error) return Response.json({error: 'Could not load updates.'}, {status: 503});
  return Response.json({release: data?.length ? {...currentRelease, id: version} : null}, {headers: {'Cache-Control': 'no-store'}});
}
