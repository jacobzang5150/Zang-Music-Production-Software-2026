import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startDateLabel,currentProjectDate,newProject,newOverdub,ProjectSchema,daysLeft,rankProjects,progress} from '../lib/projects.ts';
import {templateFromProject,applyProjectTemplate} from '../lib/project-templates.ts';
test('new forms and template-created projects default to the local calendar date',()=>{
 const today=currentProjectDate();
 assert.equal(newProject().startDate,today);
 assert.equal(newOverdub().startDate,today);
 assert.equal(currentProjectDate(new Date(2026,0,2,0,30)),'2026-01-02');
 const model=templateFromProject({...newProject(),startDate:'2000-01-01'});
 assert.equal(applyProjectTemplate(model).startDate,today);
});
test('past and future dates persist without changing project ranking, deadlines or progress',()=>{
 const project={...newProject(),client:'Artist',name:'Song',type:'Single' as const,stages:[{id:'stage',name:'Mix',weight:100}],songs:[{id:'song',name:'Song',completed:[]}]};
 const older=ProjectSchema.parse({...project,startDate:'2000-01-01'}),future=ProjectSchema.parse({...project,startDate:'2099-12-31'});
 assert.equal(older.startDate,'2000-01-01');assert.equal(future.startDate,'2099-12-31');
 assert.equal(daysLeft(older),daysLeft(future));assert.equal(progress(older),progress(future));
 const other={...project,id:'other',deadline:'2026-12-31'};
 assert.deepEqual(rankProjects([older,other]).map(p=>p.id),rankProjects([future,other]).map(p=>p.id));
 assert(ProjectSchema.safeParse({...project,startDate:undefined}).success);
 assert(!ProjectSchema.safeParse({...project,startDate:'2026-02-30'}).success);
});

test('completed cards show the edited local start date even when creation was later',()=>{
 const project={createdAt:'2026-12-12T10:00:00Z',startDate:'2026-03-08'};
 assert.equal(startDateLabel(project),new Date(2026,2,8).toLocaleDateString());
 assert.equal(startDateLabel({...project,startDate:''}),'—');
 assert.equal(startDateLabel({}),'—');
});
