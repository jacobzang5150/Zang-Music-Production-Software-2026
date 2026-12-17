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
  assert.deepEqual(missedUpdates([], true)?.items.map(i => i.topic), ['Completion stages']);
});
