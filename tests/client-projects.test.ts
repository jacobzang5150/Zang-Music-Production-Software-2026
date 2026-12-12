import test from 'node:test';
import assert from 'node:assert/strict';
import {clientProjects,newProject,newOverdub} from '../lib/projects.ts';

test('profiles include all statuses and overdubs, respecting links and ambiguous legacy names',()=>{
 const client={id:'one',name:'Artist'};
 const base={...newProject(),clientId:'one',client:'Former name'};
 const rows=[
  {...base,name:'Album',deliveredAt:'2026-01-01',paymentReceivedAt:'2026-01-02'},
  {...newOverdub(),clientId:'one',name:'Guitar'},
  {...base,name:'Single',onHold:true},
  {...base,name:'EP',deliveredAt:'2026-01-01'},
  {...base,name:'Demo',clientId:undefined,client:' artist '},
  {...base,name:'Wrong',clientId:'two',client:'Artist'},
 ];
 assert.deepEqual(clientProjects(rows,client,[client]).map(p=>p.name),['Demo','EP','Guitar','Single','Album']);
 assert.deepEqual(clientProjects(rows,client,[client,{name:'Artist'}]).map(p=>p.name),['EP','Guitar','Single','Album']);
});
