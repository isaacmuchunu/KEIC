import {createHash,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {open,link,unlink,realpath,lstat} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {ServiceUnavailableException} from '@nestjs/common';

// Local synthetic evidence adapter only. Dedicated private volume, no public download route.
// Digest names are not authorization tokens. No user-controlled path components.
export async function retainSyntheticEvidence(base64:string,sha256:string):Promise<boolean>{
 const mode=process.env.KEIC_EVIDENCE_MODE;
 if(!mode||mode==='DISABLED')return false;
 if(mode!=='LOCAL_SYNTHETIC'||process.env.NODE_ENV==='production'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true')throw new ServiceUnavailableException('Evidence storage unavailable');
 const root=process.env.KEIC_EVIDENCE_DIR;
 const bytes=Buffer.from(base64,'base64');
 if(!root||!isAbsolute(root)||!bytes.length||bytes.length>180000||bytes.toString('base64')!==base64||!/^[a-f0-9]{64}$/.test(sha256)||createHash('sha256').update(bytes).digest('hex')!==sha256)throw new ServiceUnavailableException('Evidence integrity check failed');
 let temp:string|undefined;
 try{
  const dir=await lstat(root);
  if(!dir.isDirectory()||dir.isSymbolicLink()||(dir.mode&0o077)!==0||await realpath(root)!==root)throw Error('Unsafe evidence directory');
  const target=join(root,sha256),candidate=join(root,'.'+randomUUID()+'.tmp');
  const f=await open(candidate,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  temp=candidate;
  try{await f.writeFile(bytes);await f.sync();}finally{await f.close();}
  try{await link(candidate,target);}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
  const existing=await open(target,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
   const info=await existing.stat();
   if(!info.isFile()||info.size!==bytes.length||(info.mode&0o077)!==0)throw Error('Invalid evidence object');
   const stored=await existing.readFile();
   if(!stored.equals(bytes))throw Error('Evidence mismatch');
  }finally{await existing.close();}
  await unlink(candidate);temp=undefined;
  const directory=await open(root,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try{await directory.sync();}finally{await directory.close();}
  return true;
 }catch{throw new ServiceUnavailableException('Evidence storage unavailable');}
 finally{if(temp)await unlink(temp).catch(()=>undefined);}
}
