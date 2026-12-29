import test from 'node:test';
import assert from 'node:assert/strict';
import {formatMoney} from '../lib/money.ts';

test('whole-dollar USD values omit .00 while retaining grouping and currency symbols',()=>{
 assert.equal(formatMoney(0),'$0');
 assert.equal(formatMoney(80),'$80');
 assert.equal(formatMoney(1250),'$1,250');
 assert.equal(formatMoney(1_000_000),'$1,000,000');
 assert.equal(formatMoney(-75),'-$75');
});
test('nonzero cents are always displayed with two decimal digits',()=>{
 assert.equal(formatMoney(0.01),'$0.01');
 assert.equal(formatMoney(80.5),'$80.50');
 assert.equal(formatMoney(1250.25),'$1,250.25');
 assert.equal(formatMoney(-75.1),'-$75.10');
});
test('computed amounts round to cents before deciding whether .00 is necessary',()=>{
 assert.equal(formatMoney(99.999999999),'$100');
 assert.equal(formatMoney(0.1+0.2),'$0.30');
 assert.equal(formatMoney(1.005),'$1.01');
 assert.equal(formatMoney(1.999),'$2');
});
