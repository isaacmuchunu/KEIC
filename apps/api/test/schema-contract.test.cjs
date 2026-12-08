const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const schema=fs.readFileSync(path.join(__dirname,'../prisma/schema.prisma'),'utf8');
const constraints=fs.readFileSync(path.join(__dirname,'../prisma/constraints/foundation.sql'),'utf8');
test('foundation models declared',()=>{
 for(const model of ['AccessRole','Permission','RoleAssignment','DomainEntitlement','Delegation','ApprovalAuthority','JurisdictionRelationship','JurisdictionGeometryVersion','AdministrativeBoundary','JurisdictionCrosswalk','InstitutionIdentifier','InstitutionLevel','InstitutionJurisdictionMembership','AcademicPeriod','CurriculumVersion','GradeReference','LearningAreaReference','SeniorPathwayReference']) assert.match(schema,new RegExp('model '+model+'\\s*\\{'));
});
test('no actual database credential in schema',()=>assert.match(schema,/url\s*=\s*env\("DATABASE_URL"\)/));
test('planned SQL guards for scopes and intervals',()=>{assert.match(constraints,/num_nonnulls/);assert.match(constraints,/membership_interval/);assert.match(constraints,/academic_period_valid/);});
