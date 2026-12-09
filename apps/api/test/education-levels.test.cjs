const test=require('node:test'),assert=require('node:assert/strict');const {validatePayload}=require('../dist/domain/import-validation');const {sneStages}=require('../dist/domain/education-levels');
test('SNE stage-based enrolment preserves stage, sex and count; cannot masquerade as regular grade',()=>{for(const gradeCode of sneStages){assert.deepEqual(validatePayload('ENROLMENT',{level:'SNE',gradeCode,sexCode:'F',count:0}),[]);assert.ok(validatePayload('ENROLMENT',{level:'PRIMARY',gradeCode,sexCode:'F',count:1}).includes('INVALID_DOMAIN_FACT'));}assert.ok(validatePayload('ENROLMENT',{level:'SNE',gradeCode:'G1',sexCode:'M',count:1}).includes('INVALID_DOMAIN_FACT'));});

test('every canonical grade belongs to exactly one education level; reject all cross-level combinations',()=>{
 const {educationLevels,gradesByLevel,gradeMatchesLevel}=require('../dist/domain/education-levels');
 const {metric,validateFilters}=require('../dist/domain/analytics');
 const expected={PRE_PRIMARY:['PP1','PP2'],PRIMARY:['G1','G2','G3','G4','G5','G6'],JUNIOR:['G7','G8','G9'],SENIOR:['G10','G11','G12'],SNE:['SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL']};
 assert.deepEqual(gradesByLevel,expected);
 for(const level of educationLevels)for(const [owner,grades] of Object.entries(expected))for(const gradeCode of grades){
  assert.equal(gradeMatchesLevel(level,gradeCode),owner===level);
  const p={level,gradeCode,sexCode:'F',count:1};
  assert.equal(validatePayload('ENROLMENT',p).length===0,owner===level);
  const check=()=>validateFilters(metric('reported_enrolment'),{level,gradeCode});
  if(owner===level)assert.doesNotThrow(check);else assert.throws(check,/INVALID_ENROLMENT_DIMENSION/);
 }
 for(const grade of ['G0','G13','PP3','FORM1','__proto__'])assert.equal(gradeMatchesLevel('PRIMARY',grade),false);
});
