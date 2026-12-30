import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYearRecap,recapSlides,availableRecapYear,firstAutomaticRecapYear,yearlyRecapReceipt,type RecapProjectRecord} from '../lib/year-recap.ts';

import {recapPosterContent,recapPosterDescription,posterWidth,posterHeight,posterScale} from '../lib/recap-poster.ts';

const records:RecapProjectRecord[]=[
 {id:'one',data:{type:'Single',client:'Artist A',name:'First',deliveredAt:'2026-03-02T12:00:00Z'},created_at:'2026-03-01T12:00:00Z'},
 {id:'two',data:{type:'EP',client:'Artist A',name:'Second',deliveredAt:'2026-03-11T12:00:00Z'},created_at:'2026-03-01T12:00:00Z'},
 {id:'three',data:{type:'Overdub',client:'Artist B',name:'Third',deliveredAt:'2026-06-01T12:00:00Z'}},
 {id:'four',data:{type:'LP',client:'Artist C',name:'Next year',deliveredAt:'2027-01-02T12:00:00Z'}},
 {id:'five',data:{type:'Single',client:'Artist C',name:'Still in progress',deliveredAt:null}}
];

test('yearly recap preserves delivered project counts, frequent client and duration rankings',()=>{
 const recap=buildYearRecap(records,2026,'America/Chicago');
 assert.deepEqual(recap.counts,{Single:1,EP:1,LP:0,Overdub:1});
 assert.equal(recap.topClient,'Artist A');
 assert.deepEqual(recap.fastest,{name:'Artist A — First',days:1});
 assert.deepEqual(recap.longest,{name:'Artist A — Second',days:10});
 assert.equal(recap.unknownDuration,1);
 assert.deepEqual(Object.keys(recap),['year','counts','workload','topClient','fastest','longest','unknownDuration','method']);
});

test('the seven story slides contain no financial statistics, and finish with the downloadable recap card',()=>{
 const slides=recapSlides(buildYearRecap(records,2026,'America/Chicago'));
 assert.deepEqual(slides.map(s=>s[0]),['Your year in Record Room','Records delivered','Your workload','Your most frequent client','Your fastest project','Your longest project','Your year, on record']);
 assert.equal(slides.at(-1)![1],'Download your Yearly Wrapped PDF');
 assert.doesNotMatch(JSON.stringify(slides),/Behind the numbers/);
 assert.doesNotMatch(JSON.stringify(slides),/income|invoice|paying|paid|reimbursements|\$/i);
});
test('empty year keeps all nonfinancial slides and provides sensible unavailable durations',()=>{
 const result=buildYearRecap([],2026,'America/Chicago');
 assert.equal(result.topClient,'No records yet');
 assert.equal(result.fastest,null);
 assert.equal(result.longest,null);
 assert.equal(recapSlides(result).length,7);
});

test('December 15 unlocks Yearly Wrapped at local midnight, not UTC midnight',()=>{
 assert.equal(availableRecapYear(new Date('2026-12-15T05:59:59Z'),'America/Chicago'),null);
 assert.equal(availableRecapYear(new Date('2026-12-15T06:00:00Z'),'America/Chicago'),2026);
 assert.equal(availableRecapYear(new Date('2026-12-14T15:00:00Z'),'Asia/Tokyo'),2026);
 assert.equal(availableRecapYear(new Date('2026-12-15T00:00:00Z'),'America/Los_Angeles'),null);
 assert.equal(availableRecapYear(new Date('2026-12-31T12:00:00Z'),'America/Chicago'),2026);
});

test('December 31 is included; January 1 closes the window until next December 15',()=>{
 assert.equal(firstAutomaticRecapYear,2026);
 assert.equal(availableRecapYear(new Date('2027-01-01T05:59:59Z'),'America/Chicago'),2026);
 assert.equal(availableRecapYear(new Date('2027-01-01T06:00:00Z'),'America/Chicago'),null);
 assert.equal(availableRecapYear(new Date('2027-07-05T12:00:00Z'),'America/Chicago'),null);
 assert.equal(availableRecapYear(new Date('2027-12-14T12:00:00Z'),'America/Chicago'),null);
 assert.equal(availableRecapYear(new Date('2027-12-15T12:00:00Z'),'America/Chicago'),2027);
 assert.notEqual(yearlyRecapReceipt(2026),yearlyRecapReceipt(2027));
});

test('rebuilding the recap reflects newly added projects, song entries and checkoffs, including ongoing work',()=>{
 const song=(id:string,completed:string[]=[])=>({id,name:id,completed});
 const initial:RecapProjectRecord[]=[
  {id:'old-done',data:{type:'Single',client:'Artist',name:'Old completed',startDate:'2025-01-01',deliveredAt:'2025-12-30T12:00:00Z',songs:[song('old',['s1'])]}},
  {id:'carry',data:{type:'EP',client:'Artist',name:'Ongoing',startDate:'2025-12-31',deliveredAt:null,songs:[song('one',['s1']),song('two')]}},
  {id:'future',data:{type:'Single',client:'Artist',name:'Future',startDate:'2027-01-01',deliveredAt:null,songs:[song('future')]}},
  {id:'delivered',data:{type:'Single',client:'Artist',name:'Completed',startDate:'2026-12-01',deliveredAt:'2026-12-16T12:00:00Z',songs:[song('done',['s1'])]}}
 ];
 const before=buildYearRecap(initial,2026,'America/Chicago');
 assert.deepEqual(before.workload,{projects:2,songs:3,checkoffs:2});
 const changed=structuredClone(initial);
 changed[1].data.songs!.push(song('three',['s1']));
 changed[1].data.songs![1].completed.push('s1');
 changed.push({id:'new',created_at:'2026-12-24T12:00:00Z',data:{type:'Single',client:'New Artist',name:'New project',deliveredAt:null,songs:[song('new')]}});
 const after=buildYearRecap(changed,2026,'America/Chicago');
 assert.deepEqual(after.workload,{projects:3,songs:5,checkoffs:4});
 assert.deepEqual(after.counts,before.counts);
 assert.match(recapSlides(after)[2][1],/3 projects · 5 song entries · 4 stage checkoffs/);
 changed[4].data.deliveredAt='2026-12-29T12:00:00Z';
 assert.equal(buildYearRecap(changed,2026,'America/Chicago').counts.Single,2);
 changed.splice(4,1);
 assert.equal(buildYearRecap(changed,2026,'America/Chicago').workload.projects,2);
});

test('the poster includes all seven workload and delivery metrics and highlights, but no financial statistics',()=>{
 const result=buildYearRecap(records,2026,'America/Chicago'),poster=recapPosterContent(result);
 assert.deepEqual(poster.delivered.map(s=>s.value),[1,1,0,1]);
 assert.deepEqual(poster.workload.map(s=>s.value),[4,0,0]);
 assert.equal(poster.client,'Artist A');
 assert.equal(poster.fastest?.days,1);
 assert.equal(poster.longest?.days,10);
 assert.match(recapPosterDescription(result),/Most frequent client: Artist A/);
 assert.doesNotMatch(JSON.stringify(poster),/income|invoice|paying|paid|reimbursements|\$/i);
 assert.equal(posterWidth*posterScale,2880);assert.equal(posterHeight*posterScale,1920);
});
