import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
import ts from 'typescript';
import {signGatewayRequest} from '../lib/gateway-auth.ts';
import {createInvoice} from '../lib/invoice.ts';
import {newOverdub,paymentStatus} from '../lib/projects.ts';
test('gateway integrates saved clients, ownership, revision checks, delivery and payment',async()=>{
 const root=new URL('../',import.meta.url),file=new URL('.sites-runtime/gateway-flow-test.mjs',root);
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const privateKey=await crypto.subtle.exportKey('jwk',pair.privateKey),publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey);
 let handler:(r:Request)=>Promise<Response>;const g=globalThis as any,oldDeno=g.Deno,oldFetch=globalThis.fetch;
 const tables:Record<string,any[]>={studio_clients:[],studio_projects:[],studio_leads:[],studio_drive_folders:[],studio_drive_auth:[],studio_budgets:[],studio_invoices:[],studio_completion_history:[]};
 g.__gatewayTestKey=publicKey;g.Deno={env:{get:(k:string)=>({SUPABASE_URL:'https://test.invalid',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_test"}'} as Record<string,string>)[k]},serve:(h:typeof handler)=>{handler=h}};
 globalThis.fetch=async(input:any,options:any={})=>{
  const url=new URL(String(input)),table=url.pathname.split('/').at(-1)!;
  if(table==='studio_budget_operation'){
   const args=JSON.parse(options.body),row=tables.studio_budgets.find(r=>r.owner===args.p_owner&&r.id===args.p_id);
   if(!row)return Response.json({error:'Budget not found',status:404});
   if(args.p_action==='save'){
    if(row.revision!==args.p_revision)return Response.json({error:'Budget changed',status:409});
    row.data=args.p_data;row.revision++;
   }
   const member=tables.studio_projects.find(r=>r.owner===args.p_owner&&r.id===args.p_id);
   return Response.json({budget:{...row.data,revision:row.revision,budgetKey:'project:'+row.id,linkedProjects:[{id:row.id,client:member.data.client,name:member.data.name}],availableProjects:[]}});
  }
  let rows=tables[table];assert(rows,table);
  const query=url.searchParams;const matches=(r:any)=>[...query].every(([k,v])=>!v.startsWith('eq.')||String(k==='name_key'?r.data.name.trim().toLowerCase():r[k])===v.slice(3));
  if(table==='studio_completion_history'){assert.equal(query.get('owner')?.startsWith('eq.'),true);assert.equal(query.get('order'),'id.desc');assert.equal(query.get('limit'),'101');if(query.has('id'))assert.match(query.get('id')!,/^lt\.[0-9]+$/);return Response.json(rows.filter(matches).filter(r=>!query.has('id')||r.id<Number(query.get('id')!.slice(3))).sort((a,b)=>b.id-a.id).slice(0,101))}
  if((options.method||'GET')==='GET')return Response.json(rows.filter(matches).slice(Number(query.get('offset')||0),Number(query.get('offset')||0)+Number(query.get('limit')||1000)));
  const body=options.body?JSON.parse(options.body):null;
  if(options.method==='POST'){const conflict=rows.find(r=>r.owner===body.owner&&(r.id===body.id||(table==='studio_clients'&&r.data.name.trim().toLowerCase()===body.data.name.trim().toLowerCase())));if(conflict)return String(options.headers.Prefer).includes('ignore-duplicates')?Response.json([]):Response.json({error:'Duplicate'},{status:409});rows.push(body);return Response.json([body]);}
  const chosen=rows.filter(matches);if(options.method==='PATCH'){chosen.forEach(r=>Object.assign(r,body));return Response.json(chosen);}
  if(options.method==='DELETE'){tables[table]=rows.filter(r=>!matches(r));return Response.json(chosen);}
  throw new Error('Unexpected database method');
 };
 try{
  let source=await readFile(new URL('supabase/functions/studio-data/index.ts',root),'utf8');
  source=source.replace("import publicKey from './public-key.json' with {type:'json'};",'const publicKey=globalThis.__gatewayTestKey;').replaceAll("'../../../lib/","'../lib/");
  await mkdir(new URL('.sites-runtime/',root),{recursive:true});await writeFile(file,ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText);await import(file.href);
  async function call(resource:'projects'|'clients'|'folders'|'driveAuth'|'budgets'|'invoices'|'history',action:'list'|'save'|'import'|'delete',extra:Record<string,unknown>={},owner='owner-a'){
   const token=await signGatewayRequest(privateKey,{owner,resource,action,...extra});const response=await handler(new Request('https://edge.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})}));return {status:response.status,data:await response.json() as any};
  }
  tables.studio_completion_history=Array.from({length:102},(_,i)=>({id:i+1,owner:'owner-a',project_id:i%2?'p1':'p2',client_name:'Artist',project_name:'Record',song_id:'song',song_name:'Song',stage_id:'stage',stage_name:'Tracking',checked_at:'2026-11-23T00:00:00Z'}));
  const history=await call('history','list');assert.equal(history.data.items.length,100);assert.equal(history.data.nextCursor,'3');assert.equal(history.data.items[0].id,'102');
  const older=await call('history','list',{historyCursor:history.data.nextCursor});assert.equal(older.data.items.length,2);assert.equal(older.data.nextCursor,null);
  const scoped=await call('history','list',{id:'p1'});assert(scoped.data.items.every((e:any)=>e.projectId==='p1'));
  assert.equal((await call('history','list',{},'owner-b')).data.items.length,0);
  assert.equal((await call('history','list',{historyCursor:'1,or(owner.eq.other)'})).status,400);
  assert.equal((await call('history','save')).status,405);
  let r=await call('clients','save',{project:{id:'ignored',name:'Artist'},revision:0});assert.equal(r.status,200);const client=r.data;
  r=await call('clients','save',{project:{id:'other',name:' artist '},revision:0});assert.equal(r.data.id,client.id);assert.equal(tables.studio_clients.length,1);
  r=await call('clients','list',{},'owner-b');assert.deepEqual(r.data,[]);
  r=await call('clients','save',{project:{...client,phone:'555-0100',email:'artist@example.com',notes:'Prefers email'},revision:client.revision});
  assert.equal(r.status,200);assert.equal(r.data.phone,'555-0100');assert.equal(r.data.revision,2);
  r=await call('clients','save',{project:{...client,phone:'stale'},revision:1});assert.equal(r.status,409);
  r=await call('clients','save',{project:{...client,phone:'other account'},revision:2},'owner-b');assert.equal(r.status,409);
  r=await call('clients','save',{project:{id:'new',name:'Artist'},revision:0});assert.equal(r.data.email,'artist@example.com');assert.equal(r.data.notes,'Prefers email');
  const draft=newOverdub();draft.instrumentType='Guitar';draft.name='Song';draft.client=client.name;draft.clientId=client.id;draft.songs[0].name='Song';draft.stages[0].deadline='2026-11-14T18:00:00.000Z';
  r=await call('projects','save',{project:draft,revision:0},'owner-b');assert.equal(r.status,400);
  r=await call('projects','save',{project:draft,revision:0});assert.equal(r.status,200);let project=r.data;assert.equal(project.stages[0].deadline,draft.stages[0].deadline);
  assert.equal(tables.studio_budgets.length,1);
  let budget=await call('budgets','list',{id:project.id});assert.equal(budget.data[0].revision,1);const workbook=budget.data[0];
  budget=await call('budgets','list',{id:project.id},'owner-b');assert.equal(budget.status,404);
  budget=await call('budgets','save',{project:workbook,revision:1},'owner-b');assert.equal(budget.status,404);
  budget=await call('budgets','save',{project:workbook,revision:1});assert.equal(budget.status,200);assert.equal(budget.data.revision,2);
  budget=await call('budgets','save',{project:workbook,revision:1});assert.equal(budget.status,409);
  budget=await call('budgets','save',{project:workbook,revision:0});assert.equal(budget.status,400);
  assert.equal(tables.studio_projects[0].revision,project.revision);

  r=await call('projects','save',{project:{...project,deliveredAt:'2000-01-01T00:00:00.000Z'},revision:project.revision});assert.equal(r.status,200);project=r.data;assert.notEqual(project.deliveredAt,'2000-01-01T00:00:00.000Z');const deliveredAt=project.deliveredAt;
  r=await call('projects','save',{project:{...project,name:'Edited'},revision:project.revision});assert.equal(r.status,200);project=r.data;assert.equal(project.deliveredAt,deliveredAt);
  r=await call('projects','save',{project,revision:1});assert.equal(r.status,409);
  r=await call('projects','save',{project:{...project,paymentReceivedAt:new Date().toISOString()},revision:project.revision});assert.equal(r.status,200);assert.equal(paymentStatus(r.data).state,'paid');assert.equal(r.data.deliveredAt,deliveredAt);

  const invoice=createInvoice(project,{...workbook,revision:2,budgetKey:'project:'+project.id});
  r=await call('invoices','save',{project:invoice,revision:0});assert.equal(r.status,200);assert.equal(r.data.revision,1);
  r=await call('invoices','save',{project:invoice,revision:0});assert.equal(r.status,409);
  r=await call('invoices','list',{id:invoice.id},'owner-b');assert.deepEqual(r.data,[]);
  r=await call('invoices','save',{project:{...invoice,amountReceived:50},revision:1},'owner-b');assert.equal(r.status,409);
  r=await call('invoices','save',{project:{...invoice,amountReceived:50},revision:1});assert.equal(r.status,200);assert.equal(r.data.revision,2);
  r=await call('invoices','save',{project:invoice,revision:1});assert.equal(r.status,409);
  r=await call('invoices','save',{project:{...invoice,payee:''},revision:2});assert.equal(r.status,400);
  r=await call('invoices','delete',{id:invoice.id,revision:2});assert.equal(r.status,400);

  const reservation={id:'a'.repeat(64),account:'google-account',folderId:'folder-one',parent:'root',name:'Album',mayCreate:true};
  r=await call('folders','save',{project:reservation});assert.equal(r.status,200);
  r=await call('folders','save',{project:{...reservation,folderId:'losing-concurrent-id'}});assert.equal(r.data.folderId,'folder-one');assert.equal(tables.studio_drive_folders.length,1);
  r=await call('folders','list',{},'owner-b');assert.deepEqual(r.data,[]);
  r=await call('folders','import',{project:{projectId:project.id,reservationId:reservation.id,expectedUrl:''}},'owner-b');assert.equal(r.status,404);
  const beforeLink=structuredClone(tables.studio_projects[0]);
  r=await call('folders','import',{project:{projectId:project.id,reservationId:reservation.id,expectedUrl:''}});assert.equal(r.status,200);assert.equal(r.data.deliverablesUrl,'https://drive.google.com/drive/folders/folder-one');assert.equal(r.data.paymentReceivedAt,beforeLink.data.paymentReceivedAt);assert.equal(r.data.revision,beforeLink.revision+1);
  const second={...reservation,id:'b'.repeat(64),folderId:'folder-two'};await call('folders','save',{project:second});
  r=await call('folders','import',{project:{projectId:project.id,reservationId:second.id,expectedUrl:''}});assert.equal(r.status,409);assert.equal(tables.studio_projects[0].data.deliverablesUrl,'https://drive.google.com/drive/folders/folder-one');

  const storedAuth={id:'connection',sealed:'v1.YWJjZGVmZ2hpamts.YWJjZGVmZ2hpamtsbW5vcHFyc3Q='};
  r=await call('driveAuth','save',{project:storedAuth,revision:0});assert.equal(r.status,200);
  r=await call('driveAuth','list',{},'owner-b');assert.deepEqual(r.data,[]);
  r=await call('driveAuth','save',{project:storedAuth,revision:0});assert.equal(r.status,409);
  r=await call('driveAuth','save',{project:storedAuth,revision:1});assert.equal(r.status,200);
  r=await call('driveAuth','delete',{},'owner-b');assert.equal(r.status,200);assert.equal(tables.studio_drive_auth.length,1);
  r=await call('driveAuth','delete');assert.equal(r.status,200);assert.equal(tables.studio_drive_auth.length,0);
  r=await call('clients','delete',{id:client.id,revision:2},'owner-b');assert.equal(r.status,409);
  r=await call('clients','delete',{id:client.id,revision:1});assert.equal(r.status,409);
  r=await call('clients','delete',{id:client.id,revision:2});assert.equal(r.status,200);
  r=await call('clients','list');assert(!r.data.some((item:any)=>item.id===client.id));
  const deleted=tables.studio_clients.find(item=>item.id===client.id);
  assert.deepEqual(deleted.data,{id:client.id,name:client.name,deleted:true});
  r=await call('clients','save',{project:client,revision:2});assert.equal(r.status,409);
  const retained=tables.studio_projects.find(item=>item.id===project.id);
  r=await call('projects','save',{project:retained.data,revision:retained.revision});assert.equal(r.status,200);
  r=await call('clients','list');assert(!r.data.some((item:any)=>item.id===client.id));
  r=await call('clients','save',{project:{id:'fresh',name:client.name},revision:0});assert.equal(r.status,200);assert.equal(r.data.id,client.id);assert.equal(r.data.email,undefined);
 }finally{globalThis.fetch=oldFetch;g.Deno=oldDeno;delete g.__gatewayTestKey;await unlink(file).catch(()=>{})}
});
