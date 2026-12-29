import test from 'node:test';
import assert from 'node:assert/strict';
import {copyShareAfterSave} from '../lib/project-share-client.ts';

class FakeItem {
 readonly data:Record<string,Promise<Blob>>;
 constructor(data:Record<string,Promise<Blob>>){this.data=data}
}
const Item=FakeItem as unknown as typeof ClipboardItem;
const link='https://recordroomhq.com/share/confirmed?v=2';

test('copy reserves the clipboard on the click and waits for the confirmed link',async()=>{
 let finish!:(value:string)=>void;
 const pending=new Promise<string>(resolve=>{finish=resolve});
 const calls:string[]=[];
 const clipboard={
  async write(items:ClipboardItem[]){
   calls.push('reserved');
   const data=(items[0] as unknown as FakeItem).data;
   calls.push(await (await data['text/plain']).text());
  },
  async writeText(){assert.fail('should use deferred clipboard write')}
 };
 const result=copyShareAfterSave(()=>pending,clipboard,Item);
 assert.deepEqual(calls,['reserved']);
 finish(link);
 assert.equal(await result,true);
 assert.deepEqual(calls,['reserved',link]);
});

test('failure to save budget visibility never copies an old link or reports success',async()=>{
 let fallback=false;
 const clipboard={
  async write(items:ClipboardItem[]){await (items[0] as unknown as FakeItem).data['text/plain']},
  async writeText(){fallback=true}
 };
 await assert.rejects(copyShareAfterSave(async()=>{throw Error('Save failed')},clipboard,Item),/Save failed/);
 assert.equal(fallback,false);
});

test('when deferred clipboard access is unsupported or blocked, copy the confirmed link using writeText',async()=>{
 for(const item of [Item,undefined]){
  let copied='';
  const clipboard={async write(){throw Error('Unsupported')},async writeText(text:string){copied=text}};
  assert.equal(await copyShareAfterSave(async()=>link,clipboard,item),true);
  assert.equal(copied,link);
 }
});

test('if clipboard access is denied, retain the completed save and allow manual copying',async()=>{
 let saved=false;
 const clipboard={async write(){throw Error('Denied')},async writeText(){throw Error('Denied')}};
 assert.equal(await copyShareAfterSave(async()=>{saved=true;return link},clipboard,Item),false);
 assert.equal(saved,true);
 assert.equal(await copyShareAfterSave(async()=>link,undefined,undefined),false);
});
