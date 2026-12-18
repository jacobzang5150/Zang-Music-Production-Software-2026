import test from 'node:test';
import assert from 'node:assert/strict';
import {artistNotesRequestSchema,artistNotesSchema,artistNotesMaxLength} from '../lib/artist-notes.ts';
const token='a'.repeat(64),project='project-a';

test('artists need only a valid link and project to read notes; writes carry a revision',()=>{
 assert.equal(artistNotesRequestSchema.safeParse({action:'read',token,project}).success,true);
 assert.equal(artistNotesRequestSchema.safeParse({action:'save',token,project,notes:'Revision request\nChange the vocal balance.',revision:0}).success,true);
 assert.equal(artistNotesRequestSchema.safeParse({action:'save',token,project,notes:'',revision:3}).success,true);
 assert.equal(artistNotesRequestSchema.safeParse({action:'save',token,project,notes:'test'}).success,false);
});
test('notes reject malformed access tokens, oversized text, forged owner identity, and bad revisions',()=>{
 const valid={action:'save',token,project,notes:'notes',revision:1};
 for(const override of [{token:'bad'},{project:''},{notes:'x'.repeat(artistNotesMaxLength+1)},{revision:-1},{revision:1.5},{owner:'another'}]){
  assert.equal(artistNotesRequestSchema.safeParse({...valid,...override}).success,false);
 }
 assert.equal(artistNotesSchema.safeParse({notes:'',revision:0,updatedAt:null,conflict:false}).success,true);
});
