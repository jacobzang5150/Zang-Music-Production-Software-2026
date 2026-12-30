import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYearRecap,recapSlides,latestReleasedRecapYear,firstAutomaticRecapYear,yearlyRecapReceipt,type RecapProjectRecord} from '../lib/year-recap.ts';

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
 assert.deepEqual(Object.keys(recap),['year','counts','topClient','fastest','longest','unknownDuration','method']);
});

test('the six story slides contain no financial statistics, and finish with nonfinancial methodology',()=>{
 const slides=recapSlides(buildYearRecap(records,2026,'America/Chicago'));
 assert.deepEqual(slides.map(s=>s[0]),['Your year in Record Room','Records delivered','Your most frequent client','Your fastest project','Your longest project','Behind the numbers']);
 assert.match(slides.at(-1)![1],/1 projects without usable start dates/);
 assert.doesNotMatch(JSON.stringify(slides),/income|invoice|paying|paid|reimbursements|\$/i);
});
test('empty year keeps all nonfinancial slides and provides sensible unavailable durations',()=>{
 const result=buildYearRecap([],2026,'America/Chicago');
 assert.equal(result.topClient,'No records yet');
 assert.equal(result.fastest,null);
 assert.equal(result.longest,null);
 assert.equal(recapSlides(result).length,6);
});

test('December 30 unlocks every annual recap at local midnight, not UTC midnight',()=>{
 assert.equal(latestReleasedRecapYear(new Date('2026-12-30T05:59:59Z'),'America/Chicago'),2025);
 assert.equal(latestReleasedRecapYear(new Date('2026-12-30T06:00:00Z'),'America/Chicago'),2026);
 assert.equal(latestReleasedRecapYear(new Date('2026-12-29T15:00:00Z'),'Asia/Tokyo'),2026);
 assert.equal(latestReleasedRecapYear(new Date('2026-12-30T00:00:00Z'),'America/Los_Angeles'),2025);
 assert.equal(latestReleasedRecapYear(new Date('2026-12-31T12:00:00Z'),'America/Chicago'),2026);
});

test('accounts returning after New Year can see the latest recap; the schedule repeats annually',()=>{
 assert.equal(firstAutomaticRecapYear,2026);
 assert.equal(latestReleasedRecapYear(new Date('2027-01-05T12:00:00Z'),'America/Chicago'),2026);
 assert.equal(latestReleasedRecapYear(new Date('2027-12-29T12:00:00Z'),'America/Chicago'),2026);
 assert.equal(latestReleasedRecapYear(new Date('2027-12-30T12:00:00Z'),'America/Chicago'),2027);
 assert.notEqual(yearlyRecapReceipt(2026),yearlyRecapReceipt(2027));
});
