const test=require('node:test');const assert=require('node:assert/strict');const {contractErrors}=require('../dist/domain/source-contract');
const schema={kinds:['ENROLMENT'],payloadSchemas:{ENROLMENT:{additionalProperties:false,required:['count'],properties:{count:{type:'integer',minimum:0,maximum:100}}}}};
test('closed schema accepts valid measurement',()=>assert.deepEqual(contractErrors(schema,'ENROLMENT',{count:10}),[]));
test('schema rejects missing, wrong type, extra field, range',()=>{for(const p of [{},{count:'1'},{count:1,name:'x'},{count:101}])assert.ok(contractErrors(schema,'ENROLMENT',p).length);});
test('missing contract fails closed',()=>assert.ok(contractErrors({kinds:['ENROLMENT']},'ENROLMENT',{count:1}).length));
