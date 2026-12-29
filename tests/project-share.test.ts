import test from 'node:test';
import assert from 'node:assert/strict';
import {createBudget} from '../lib/budget.ts';
import {readBudgetModel,writeBudgetModel} from '../lib/budget-model.ts';
import {newProject} from '../lib/projects.ts';
import {projectShareView,shareTokenSchema,shareOptionsSchema,projectShareTitle,groupSharedProjects} from '../lib/project-share.ts';

function fixture(){
 const p={...newProject(),id:'one',client:'Test Artist',clientId:'client1',name:'Single',type:'Single' as const,
  stages:[{id:'stage',name:'Mixing',weight:100,substages:[{id:'child',name:'Revisions'}]}],
  songs:[{id:'song',name:'Track',completed:['child']}],notes:'secret notes',timer:{elapsedMs:99,startedAt:null},
  deliverablesUrl:'https://drive.google.com/drive/folders/project-folder',paymentReceivedAt:null,deliveredAt:null};
 const original=createBudget(p),model=readBudgetModel(original);
 model.notes='private notes';model.sessions=[{id:'s',date:'2026-12-01',details:'private session',hours:3}];
 model.sections[0].rows[0]={...model.sections[0].rows[0],rate:80,quantity:2};
 const budget=writeBudgetModel(original,model);
 return {primaryId:p.id,includeOther:true,project:p,projects:[{id:'one',name:'Single',type:'Single',owner:'private owner'}],budget,budgetRequested:false,linkedBudget:false,token:'private token'};
}
test('shared project projects only read-only public fields and independent completion checks',()=>{
 const view=projectShareView(fixture()),raw=JSON.stringify(view);
 assert.equal(view.project.progress,50);
 assert.equal(view.project.songs[0].stages[0].checked,false);
 assert.equal(view.project.songs[0].stages[0].substages[0].checked,true);
 assert.equal(view.project.driveUrl,'https://drive.google.com/drive/folders/project-folder');
 for(const value of ['secret notes','private notes','private session','private owner','private token','clientId','paymentReceivedAt','timer','sheets'])assert(!raw.includes(value),value);
 assert.equal(view.budget,null);
});
test('budget requires permission for primary project and exposes only itemized expenses',()=>{
 const grant=fixture(),view=projectShareView({...grant,budgetRequested:true});
 assert.equal(view.budget?.total,160);
 assert.equal(view.budget?.sections[0].rows[0].total,160);
 assert(!JSON.stringify(view).includes('private session'));
 assert(!JSON.stringify(view).includes('private notes'));
 assert.equal(projectShareView({...grant,primaryId:'other',budgetRequested:true}).budget,null);
 assert.equal(projectShareView({...grant,budgetRequested:true,budget:null}).budget,null);
});
test('shares reject malformed tokens and unsafe Drive destinations',()=>{
 assert(shareTokenSchema.safeParse('a'.repeat(64)).success);
 assert(!shareTokenSchema.safeParse('a'.repeat(63)).success);
 assert(!shareOptionsSchema.safeParse({id:'a',includeOther:true}).success);
 const grant=fixture();
 assert.equal(projectShareView({...grant,project:{...grant.project,deliverablesUrl:'https://example.com'}}).project.driveUrl,null);
});


test('message previews use track names for one song and the full project name for multi-song releases',()=>{
 const grant=fixture(),single=projectShareView(grant);
 assert.equal(projectShareTitle(single.project),'Progress for Track by Test Artist');
 const album=projectShareView({...grant,project:{...grant.project,name:'Two Track EP',type:'EP',songs:[...grant.project.songs,{id:'song-2',name:'Next Track',completed:[]}]}});
 assert.equal(projectShareTitle(album.project),'Progress for Two Track EP by Test Artist');
});

test('client directory distinguishes delivered history without exposing payment details',()=>{
 const grant=fixture();
 const view=projectShareView({...grant,projects:[...grant.projects,{id:'past',name:'Old Song',type:'Single',delivered:true,paymentReceivedAt:'PRIVATE_PAYMENT'}]});
 const {ongoing,past}=groupSharedProjects(view.projects);
 assert.equal(ongoing.length,1);
 assert.equal(past.length,1);
 assert.equal(past[0].id,'past');
 assert(!JSON.stringify(view).includes('PRIVATE_PAYMENT'));
 assert(shareOptionsSchema.safeParse({id:'one',showBudget:false}).success);
 assert.deepEqual(shareOptionsSchema.parse({id:'one',showBudget:false,includeOther:false}),{id:'one',showBudget:false});
 const pastOnly=projectShareView({...grant,includeOther:false,canBrowseClient:true});
 assert.equal(pastOnly.canBrowseClient,true);
 assert.equal(pastOnly.includeOther,false);
});


test('combined budget heading contains only its authorized linked projects',()=>{
 const grant=fixture(),linked={...grant,budgetRequested:true,linkedBudget:true,budgetProjectIds:['one','past','not-visible'],
  projects:[...grant.projects,{id:'unlinked',name:'Unrelated same-client project',type:'Single'},
   {id:'past',name:'Past Project',type:'Single',delivered:true}]};
 assert.deepEqual(projectShareView(linked).budgetProjectNames,['Single','Past Project']);
 assert.deepEqual(projectShareView({...linked,budgetRequested:false}).budgetProjectNames,[]);
 assert.deepEqual(projectShareView({...linked,budget:null}).budgetProjectNames,[]);
 assert.deepEqual(projectShareView({...linked,primaryId:'other'}).budgetProjectNames,[]);
 assert.deepEqual(projectShareView({...linked,linkedBudget:false}).budgetProjectNames,[]);
 assert.deepEqual(projectShareView({...linked,budgetProjectIds:undefined}).budgetProjectNames,[]);
});
