const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const schema=fs.readFileSync(path.join(__dirname,'../prisma/schema.prisma'),'utf8');
test('all five domains have typed facts',()=>{for(const name of ['EnrolmentFact','AttendanceFact','TransitionFact','WorkforceFact','CompetencyFact','FacilityFact','ICTAssetFact','ConnectivityFact'])assert.ok(schema.includes('model '+name+' {'));});
test('publication selects one revision per logical key',()=>assert.match(schema,/@@id\(\[publicationId, logicalKey\]\)/));
test('principal inverse assignment relation exists',()=>assert.match(schema,/model Principal \{[^}]*assignments RoleAssignment\[\]/));
