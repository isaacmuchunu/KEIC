const test=require('node:test');const assert=require('node:assert/strict');const {parseBatchCsv}=require('../dist/domain/csv');
const header='institutionId,periodId,kind,observedAt,payload\r\n';
const id='00000000-0000-4000-8000-000000000001';
const row=id+','+id+',ENROLMENT,2026-02-01T00:00:00Z,"{""level"":""PRIMARY"",""gradeCode"":""G1"",""sexCode"":""F"",""count"":10}"';
test('CSV escaped JSON payload',()=>assert.equal(parseBatchCsv(header+row)[0].payload.count,10));
test('CSV malformed quoting denied',()=>assert.throws(()=>parseBatchCsv(header+row.slice(0,-1))));
test('CSV invalid header denied',()=>assert.throws(()=>parseBatchCsv('a,b\n1,2')));
test('CSV oversized batch denied',()=>assert.throws(()=>parseBatchCsv(header+Array(501).fill(row).join('\n'))));
