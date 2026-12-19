import test from 'node:test';
import assert from 'node:assert/strict';
import {artistNoteAcknowledgmentSchema,artistNoteNotificationsSchema,mergeArtistNoteNotifications,unreadArtistNotes} from '../lib/artist-note-notifications.ts';
const first={id:'c164fbb3-dde5-40bc-8d02-d8406f73c561',projectId:'project-a',client:'Artist A',project:'Song A',updatedAt:'2026-12-18T20:00:00Z'};
const latest={...first,id:'9f609e81-3c89-41eb-b251-df8be91fabfa',updatedAt:'2026-12-18T20:01:00Z'};
const second={...first,id:'fdb5898a-840b-4a68-8896-56c14f31671e',projectId:'project-b'};

test('reading one note notification never clears a later edit or another project',()=>{
 const dismissed=new Set([first.id]);
 assert.deepEqual(unreadArtistNotes([first,latest,second],dismissed),[latest,second]);
 assert.deepEqual(mergeArtistNoteNotifications([first,second],[latest]),[latest,second]);
});
test('acknowledgment requests accept only bounded UUID lists, never an owner identity',()=>{
 assert.equal(artistNoteAcknowledgmentSchema.safeParse({ids:[first.id]}).success,true);
 assert.equal(artistNoteAcknowledgmentSchema.safeParse({ids:[first.id],owner:'another'}).success,false);
 assert.equal(artistNoteAcknowledgmentSchema.safeParse({ids:['bad']}).success,false);
 assert.equal(artistNoteAcknowledgmentSchema.safeParse({ids:Array(101).fill(first.id)}).success,false);
 assert.equal(artistNoteNotificationsSchema.safeParse([latest]).success,true);
});
