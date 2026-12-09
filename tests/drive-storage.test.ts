import {test} from 'node:test';
import assert from 'node:assert/strict';
import {storageSummary, storageSize} from '../lib/drive-storage.ts';
test('storage uses the account quota with decimal Google storage units', () => {
  assert.deepEqual(storageSummary({usage: '6000000000', limit: '15000000000'}), {used: 6e9, limit: 15e9, remaining: 9e9, percent: 40});
  assert.equal(storageSize(15e9), '15 GB');
});
test('unlimited, exhausted, missing and invalid quota values are handled', () => {
  assert.equal(storageSummary({usage: '1'})?.percent, null);
  assert.equal(storageSummary({usage: '20', limit: '10'})?.remaining, 0);
  assert.equal(storageSummary({usage: '0', limit: '0'})?.percent, 0);
  assert.equal(storageSummary({usage: '1', limit: '0'})?.percent, 100);
  assert.equal(storageSummary({}), null);
  assert.equal(storageSummary({usage: '-5'}), null);
  assert.equal(storageSummary({usage: '1', limit: 'bad'}), null);
});
