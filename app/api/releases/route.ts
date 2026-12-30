import {getChatGPTUser} from '../../chatgpt-auth';
import {serverAuth} from '@/lib/rr-server';
import {currentReleaseId, missedUpdates} from '@/lib/releases';
import {yearlyRecapReceiptPrefix} from '@/lib/year-recap';

export async function POST() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({error: 'Sign in to view updates.'}, {status: 401});
  const db = await serverAuth();
  const unavailable = () => Response.json({error: 'Could not load updates.'}, {status: 503});
  // Page through account receipts so even long-lived accounts retain their checkpoint.
  const receipts: string[] = [];
  for (let offset = 0; ; offset += 500) {
    const {data, error} = await db.from('rr_release_views').select('release').eq('owner', user.id)
      .not('release','like',yearlyRecapReceiptPrefix+'%').order('release').range(offset, offset + 499);
    if (error) return unavailable();
    receipts.push(...data.map(row => row.release));
    if (data.length < 500) break;
  }
  let release = missedUpdates(receipts, receipts.length === 0);
  if (release) {
    const {data, error} = await db.from('rr_release_views').upsert(
      {owner: user.id, release: currentReleaseId}, {onConflict: 'owner,release', ignoreDuplicates: true},
    ).select('release');
    if (error) return unavailable();
    if (!data?.length) release = null;
  }
  return Response.json({release}, {headers: {'Cache-Control': 'no-store'}});
}
