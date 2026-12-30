import test from 'node:test';
import assert from 'node:assert/strict';
import {BackgroundWrites} from '../lib/background.ts';

test('rapid clicks are serialized per project while another project can finish',async()=>{
 const q=new BackgroundWrites();
 let release=()=>{};
 const delay=new Promise<void>(resolve=>{release=resolve});
 const revisions:number[]=[];
 q.enqueue('project:a',async()=>{await delay;return 7});
 for(let i=0;i<50;i++)q.enqueue('project:a',async revision=>{revisions.push(revision!);return revision!+1});
 q.enqueue('project:b',async()=>3);
 await q.wait('project:b');
 assert.equal(q.pending('project:'),true);
 assert.deepEqual(revisions,[]);
 release();await q.wait('project:a');
 assert.deepEqual(revisions,Array.from({length:50},(_,i)=>i+7));
 assert.equal(q.pending(),false);
});
test('failed saves keep newer edits queued and reuse the confirmed revision on retry',async()=>{
 const q=new BackgroundWrites(),seen:number[]=[];
 q.enqueue('project',async()=>8);
 q.enqueue('project',async revision=>{seen.push(revision!);if(seen.length===1)throw Error('offline');return 9});
 q.enqueue('project',async revision=>{seen.push(revision!)});
 await assert.rejects(q.wait('project'),/offline/);
 assert.deepEqual(seen,[8]);
 assert.equal(q.failures().length,1);
 q.retry('project');await q.wait('project');
 assert.deepEqual(seen,[8,8,9]);assert.equal(q.failures().length,0);
});

test('recap can wait for pending project writes without waiting for unrelated saves',async()=>{
 const q=new BackgroundWrites();
 let releaseProject=()=>{},releaseOther=()=>{};
 const project=new Promise<void>(resolve=>{releaseProject=resolve});
 const other=new Promise<void>(resolve=>{releaseOther=resolve});
 q.enqueue('project:a',async()=>{await project;return 1});
 q.enqueue('settings',async()=>{await other});
 const drain=q.drain('project:');
 releaseProject();await drain;
 assert.equal(q.pending('project:'),false);
 assert.equal(q.pending('settings'),true);
 releaseOther();await q.drain();
 assert.equal(q.pending(),false);
});
