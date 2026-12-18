import test from 'node:test';
import assert from 'node:assert/strict';
import {artistEmailMessage,artistEmailSchema,type ArtistEmailJob} from '../lib/artist-email-message.ts';
const common:ArtistEmailJob={id:'18c145f4-b777-4727-ab29-5de59bb82e16',kind:'welcome',email:'artist@example.com',confirmation:'a'.repeat(64),token:'b'.repeat(64),project:'project-1',attempt:1,payload:{}};
test('welcome email does not require verification or expose the shared capability',()=>{
 const m=artistEmailMessage(common);
 assert.match(m.text,/You’re subscribed/);
 assert.ok(!m.text.includes(common.token));
 assert.ok(!m.html.includes(common.project));
 assert.ok(m.text.includes('/notifications/'+common.confirmation+'?action=unsubscribe'));
});
test('progress email includes checkoff count but not private details or bearer link',()=>{
 const m=artistEmailMessage({...common,kind:'progress',payload:{project:'<song>',client:'Artist',completed:[{song:'Secret Song',stage:'Mixing',parent:null},{song:'Secret Song',stage:'Revisions',parent:'Mixing'}]}});
 assert.match(m.text,/2 stages have been checked off/);
 assert.ok(!m.text.includes('Secret Song'));
 assert.ok(!m.html.includes('<song>'));
 assert.ok(!m.text.includes(common.token));
 assert.ok(m.text.includes('?action=unsubscribe'));
});
test('normalize and validate subscriber addresses',()=>{
 assert.equal(artistEmailSchema.parse(' Artist@EXAMPLE.COM '),'artist@example.com');
 assert.equal(artistEmailSchema.safeParse('bad@example.com\nBCC:another@example.com').success,false);
});
