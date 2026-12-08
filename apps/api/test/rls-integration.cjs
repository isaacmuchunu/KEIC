const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
test('non-owner runtime cannot read other actor batches',async()=>{assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');try{
const sql=fs.readFileSync('scripts/runtime-role.sql','utf8').split('\n').filter(l=>!l.startsWith('--')).join('\n');
for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await db.$executeRawUnsafe(statement);
const b=await db.importBatch.findFirstOrThrow();
await db.$transaction(async tx=>{
await tx.$executeRawUnsafe('SET LOCAL ROLE keic_runtime');
assert.equal(await tx.importBatch.count(),0);
await tx.$queryRaw`SELECT set_config('keic.actor_id',${b.submittedBy},true)`;
assert.ok(await tx.importBatch.count()>0);
await tx.$queryRaw`SELECT set_config('keic.actor_id','unrelated-actor',true)`;
assert.equal(await tx.importBatch.count(),0);assert.equal(await tx.rawImportRecord.count(),0);assert.equal(await tx.validationIssue.count(),0);
});
}finally{await db.$disconnect();}});
