import test from 'node:test';
import assert from 'node:assert/strict';
import {missedUpdates, currentReleaseId} from '../lib/releases.ts';
import {legacyReleaseViews} from '../lib/legacy-release-views.ts';

test('a returning account sees missed features with each refinement summarized once', () => {
  const recap = missedUpdates([legacyReleaseViews[8][0]], false)!;
  assert.deepEqual(recap.items.map(i => i.topic), ['Completion stages', 'Project timers', 'What’s new', 'Home', 'Settings', 'Google Drive', 'Projects', 'Mobile', 'Appearance', 'Clients', 'Queue', 'Workspace', 'Notifications']);
  assert.match(recap.items[0].text, /three-dot menu/);
  assert.match(recap.items[1].text, /Running and paused timers are saved/);
  assert.match(recap.items[1].text, /desktop sidebar/);
  assert.doesNotMatch(recap.items[1].text, /Reopen running timers from/);
});

test('the newest receipt wins across deployments, hostnames and stable IDs', () => {
  assert.deepEqual(missedUpdates([legacyReleaseViews[17][1], legacyReleaseViews[2][0]], false)?.items.map(i => i.topic), ['What’s new', 'Home', 'Settings', 'Google Drive', 'Projects', 'Mobile', 'Appearance', 'Clients', 'Queue', 'Completion stages', 'Workspace', 'Notifications']);
  assert.equal(missedUpdates([currentReleaseId, legacyReleaseViews[1][0]], false), null);
  assert.deepEqual(missedUpdates([], true)?.items.map(i => i.topic), ['Projects']);
});

test('owner-only releases never create a recap or appear in combined update history',()=>{
 for(const receipt of ['2026-12-17-artist-email-card-width','2026-12-18-account-usage-dashboard','2026-12-18-owner-account-list-fix']){
  const recap=missedUpdates([receipt],false)!;
  assert.deepEqual(recap.items.map(item=>item.topic),['Projects','Queue']);
  assert.match(recap.items[0].text,/Artists can write and save notes/);
 }
 const recap=missedUpdates(['2026-12-17-artist-email-notifications'],false)!;
 assert.deepEqual(recap.items.map(item=>item.topic),['Projects','Queue']);
 assert.doesNotMatch(JSON.stringify(recap),/account usage|owner dashboard|daily workspace visits/i);
});

test('queue search removal is announced once and leaves Home search available',()=>{
 const recap=missedUpdates(['2026-12-19-payment-card-delivery-date'],false)!;
 assert.deepEqual(recap.items.map(item=>item.topic),['Queue','Projects']);
 assert.match(recap.items[0].text,/full session order/);
 assert.match(recap.items[0].text,/Search remains available on Home/);
 assert.equal(missedUpdates([currentReleaseId],false),null);
});

test('the Artist View copy fix appears in the newest recap',()=>{
 const recap=missedUpdates(['2026-12-21-queue-search-removal'],false)!;
 assert.deepEqual(recap.items.map(item=>item.topic),['Projects']);
 assert.match(recap.items[0].text,/saves the sharing preference before copying/);
});
