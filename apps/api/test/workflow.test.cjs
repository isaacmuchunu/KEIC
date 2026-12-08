const test=require('node:test');const assert=require('node:assert/strict');
const {interventionNext,riskNext}=require('../dist/domain/workflow');
test('approval cannot skip review',()=>assert.throws(()=>interventionNext('DRAFT','approve')));
test('verification follows completion',()=>{assert.equal(interventionNext('IN_PROGRESS','complete'),'AWAITING_VERIFICATION');assert.equal(interventionNext('AWAITING_VERIFICATION','verify'),'VERIFIED');assert.throws(()=>interventionNext('IN_PROGRESS','close'));});
test('risk review required',()=>{assert.throws(()=>riskNext('OPEN','verify'));assert.equal(riskNext('UNDER_REVIEW','verify'),'VERIFIED');});
