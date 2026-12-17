import {artistDriveRequestSchema,PublicArtistDrive} from '@/lib/artist-drive-access';
import {readShare} from '@/lib/project-share-store';
import {callStudioDatabase} from '@/lib/supabase';
import {openDriveToken} from '@/lib/drive-token-vault';
import {DriveError} from '@/lib/drive-files';

export const dynamic='force-dynamic';
export const maxDuration=60;
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
async function shareOwner(token:string){
 const key=process.env.SUPABASE_SECRET_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!key||!url)throw Error('Database unavailable');
 const headers:Record<string,string>={apikey:key};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 const q=new URLSearchParams({token:'eq.'+token,select:'owner',limit:'1'});
 const result=await fetch(url+'/rest/v1/studio_project_shares?'+q,{headers,cache:'no-store'});
 if(!result.ok)throw Error('Database unavailable');
 const rows=await result.json() as {owner:string}[];
 return rows[0]?.owner;
}
// Read only the owner's boolean link-sharing preference, never the rest of
// the private settings. Resolve the owner exclusively from the verified share.
async function linkSharingEnabled(owner:string){
 const key=process.env.SUPABASE_SECRET_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!key||!url||!/^beta:[0-9a-f-]{36}$/i.test(owner))throw Error('Database unavailable');
 const headers:Record<string,string>={apikey:key};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 const q=new URLSearchParams({owner:'eq.'+owner.slice(5),select:'publicFolders:settings->publicFolders',limit:'1'});
 const result=await fetch(url+'/rest/v1/rr_profiles?'+q,{headers,cache:'no-store'});
 if(!result.ok)throw Error('Sharing settings unavailable');
 const rows=await result.json() as {publicFolders?:boolean}[];
 return rows[0]?.publicFolders===true;
}
async function savedConnection(owner:string){
 const {GOOGLE_DRIVE_CLIENT_ID:clientId,GOOGLE_DRIVE_CLIENT_SECRET:clientSecret,GOOGLE_DRIVE_TOKEN_KEY:key}=process.env;
 if(!clientId||!clientSecret||!key)throw Error('Drive unavailable');
 const stored=await callStudioDatabase({owner,resource:'driveAuth',action:'list'});
 if(!stored.ok)throw Error('Drive connection unavailable');
 const record=(await stored.json() as {id:string;sealed:string}[]).find(r=>r.id==='connection');
 if(!record)throw new DriveError('Google Drive is not connected for this project.',503);
 const refresh=await openDriveToken(key,owner,record.sealed);
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,grant_type:'refresh_token',refresh_token:refresh}),cache:'no-store',signal:AbortSignal.timeout(20000)});
 const result=await r.json() as {access_token?:string};
 if(!r.ok||!result.access_token)throw new DriveError('The project’s Google Drive connection has expired.',503);
 return result.access_token;
}
export async function POST(req:Request){
 if(req.headers.get('Content-Type')?.split(';')[0]!=='application/json')return json({error:'Invalid request.'},400);
 // Bearer share tokens are required; no session cookies or cross-origin browser access.
 const origin=req.headers.get('Origin');
 if(origin&&origin!==new URL(req.url).origin&&origin!==process.env.RECORD_ROOM_ORIGIN)return json({error:'Invalid request origin.'},403);
 if(Number(req.headers.get('Content-Length'))>24000)return json({error:'Invalid request.'},400);
 const input=artistDriveRequestSchema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return json({error:'Invalid request.'},400);
 try{
  const {token,project}=input.data;
  // Existing share RPC validates the live token, project owner and artist identity;
  // look up the owner server-side only after the selected project is authorized.
  const view=await readShare(token,project);
  if(!view||!view.project.driveUrl)return json({error:'This shared project folder is unavailable.'},404);
  const owner=await shareOwner(token);
  if(!owner)return json({error:'This shared project folder is unavailable.'},404);
  const [access,linkSharing]=await Promise.all([savedConnection(owner),linkSharingEnabled(owner)]);
  const client=new PublicArtistDrive(view.project.driveUrl,access,fetch,linkSharing);
  const result=await client.execute(input.data,req.signal);
  result.headers.set('Cache-Control','private, no-store');
  result.headers.set('X-Content-Type-Options','nosniff');
  result.headers.set('Referrer-Policy','no-referrer');
  return result;
 }catch(e){
  if(e instanceof DriveError)return json({error:e.message},e.status||503);
  return json({error:'Google Drive is temporarily unavailable. Please retry.'},503);
 }
}
