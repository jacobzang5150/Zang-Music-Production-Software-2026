import test from 'node:test';
import assert from 'node:assert/strict';
import {featureLabels,usageFeatures,usageAccountMatches,canViewAccountUsage} from '../lib/account-usage.ts';

test('usage collection only contains coarse, allowed feature categories',()=>{
 assert.deepEqual(usageFeatures,['workspace','home','queue','clients','graphs','budget','invoice','timer','sharing','drive']);
 assert.deepEqual(Object.keys(featureLabels),usageFeatures.filter(key=>key!=='workspace'));
});
test('account search matches names and email case-insensitively',()=>{
 const account={id:'test',name:'Example Artist',email:'artist@example.invalid',createdAt:'2026-12-18',verified:true,protected:false};
 assert.equal(usageAccountMatches(account,' Example AR '),true);
 assert.equal(usageAccountMatches(account,'EXAMPLE.INVALID'),true);
 assert.equal(usageAccountMatches(account,'not matching'),false);
 assert.equal(usageAccountMatches(account,''),true);
});

test('usage dashboard requires both the verified owner email and admin permission',()=>{
 assert.equal(canViewAccountUsage('jacob@jacobzang.com',true),true);
 assert.equal(canViewAccountUsage('Jacob@JacobZang.com',true),true);
 assert.equal(canViewAccountUsage('jacob@jacobzang.com',false),false);
 assert.equal(canViewAccountUsage('someone@example.invalid',true),false);
 assert.equal(canViewAccountUsage('jacob@jacobzang.com.example.invalid',true),false);
 assert.equal(canViewAccountUsage(undefined,true),false);
});
