// Source-tree inventory, not an SBOM, attestation or deployed-image digest.
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const git=(...args)=>execFileSync('git',args,{maxBuffer:32*1024*1024});
const sha=git('rev-parse','HEAD').toString().trim(),tree=git('rev-parse','HEAD^{tree}').toString().trim();
if(!/^[a-f0-9]{40}$/.test(sha)||!/^[a-f0-9]{40}$/.test(tree)||git('status','--porcelain','--untracked-files=no').length)throw Error('Clean tracked release checkout required');
const entries=git('ls-tree','-r','-z','HEAD');
const sourceDigest=createHash('sha256').update(entries).digest('hex');
console.log(JSON.stringify({schemaVersion:1,commit:sha,tree,sourceDigest,trackedEntries:entries.toString().split('\0').filter(Boolean).length,scope:'SYNTHETIC_SOURCE_CANDIDATE',productionEnabled:false,externalEvidenceRequired:['approved IdP','source agreements','DPIA','production isolation','performance and security assessment','disaster recovery','stakeholder acceptance']},null,2));
