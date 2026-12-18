import {timingSafeEqual} from 'node:crypto';
import {dispatchArtistNotifications} from '@/lib/artist-notifications';
export const maxDuration=120;
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET;
 const actual=Buffer.from(req.headers.get('authorization')||'');
 const expected=Buffer.from('Bearer '+secret);
 if(!secret||actual.length!==expected.length||!timingSafeEqual(actual,expected))return new Response(null,{status:401});
 await dispatchArtistNotifications();
 return Response.json({ok:true});
}
