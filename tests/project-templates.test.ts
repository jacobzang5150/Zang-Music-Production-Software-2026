import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProject, newOverdub, ProjectSchema} from '../lib/projects.ts';
import {templateFromProject, applyProjectTemplate, projectTemplateSchema} from '../lib/project-templates.ts';

test('templates allow blank project fields and rebuild identities without operational state', () => {
  const source = {...newProject(), clientId: 'old-client', notes: 'Private project note', timer: {elapsedMs: 100, startedAt: null}, deliverablesUrl: 'https://drive.google.com/folder'};
  source.stages[0].substages = [{id: 'child', name: 'Review'}];
  const model = templateFromProject(source);
  assert.equal(model.clientId, 'old-client');assert(!('timer' in model));assert(!('deliverablesUrl' in model));assert(!('notes' in model));
  const a = applyProjectTemplate(model), b = applyProjectTemplate(model);
  assert.notEqual(a.id, b.id);assert.notEqual(a.stages[0].id, b.stages[0].id);
  assert.notEqual(a.stages[0].substages![0].id, b.stages[0].substages![0].id);
  assert.notEqual(a.songs[0].id, b.songs[0].id);
  assert.deepEqual(a.songs[0].completed, []);
  assert.equal(a.revision, 0);assert.equal(a.client, '');
  assert.equal(projectTemplateSchema.safeParse({...model, stages: [{id: 's', name: '', weight: 70}]}).success, false);
});
test('an overdub template produces a normal valid project when required details are entered', () => {
  const source = {...newOverdub(), client: 'Artist', name: 'Song', instrumentType: 'Piano'};
  source.songs[0].name = source.name;
  const model = templateFromProject(source), result = applyProjectTemplate(model);
  assert.equal(ProjectSchema.safeParse(result).success, true);
  assert.equal(result.type, 'Overdub');assert.equal(result.instrumentType, 'Piano');
});
