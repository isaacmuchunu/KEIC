import {createHash} from 'node:crypto';
// Transport-independent contract for approved stakeholder feeds.
// No network access or live credentials: callers must supply an approved transport.
export interface FeedPage<T>{rows:readonly T[];nextCursor:string|null}
export interface FeedTransport<T>{read(cursor:string|null,signal:AbortSignal):Promise<FeedPage<T>>}
export interface FeedPolicy{sourceId:string;contractVersion:number;maxPages:number;maxRows:number;timeoutMs:number}
export interface FeedCheckpoint{cursor:string|null;page:number;rows:number;complete:boolean}
const cursorValid=(c:unknown):c is string|null=>c===null||typeof c==='string'&&c.length>0&&c.length<=1024&&!/[\u0000-\u001f]/.test(c);
export function feedPageKey(policy:FeedPolicy,cursor:string|null):string{
 return createHash('sha256').update(JSON.stringify([policy.sourceId,policy.contractVersion,cursor])).digest('hex');
}
export async function consumeFeed<T>(policy:FeedPolicy,transport:FeedTransport<T>,checkpoint:FeedCheckpoint,commit:(rows:readonly T[],next:FeedCheckpoint,key:string)=>Promise<void>,signal?:AbortSignal):Promise<FeedCheckpoint>{
 if(!policy.sourceId||!Number.isSafeInteger(policy.contractVersion)||policy.contractVersion<1||!Number.isSafeInteger(policy.maxPages)||policy.maxPages<1||policy.maxPages>10000||!Number.isSafeInteger(policy.maxRows)||policy.maxRows<1||policy.maxRows>1000000||!Number.isSafeInteger(policy.timeoutMs)||policy.timeoutMs<1||policy.timeoutMs>60000)throw Error('Invalid feed policy');
 if(!cursorValid(checkpoint.cursor)||!Number.isSafeInteger(checkpoint.page)||checkpoint.page<0||checkpoint.page>policy.maxPages||!Number.isSafeInteger(checkpoint.rows)||checkpoint.rows<0||checkpoint.rows>policy.maxRows||typeof checkpoint.complete!=='boolean'||checkpoint.complete&&checkpoint.cursor!==null||!checkpoint.complete&&checkpoint.page>0&&checkpoint.cursor===null)throw Error('Invalid checkpoint');
 let state={...checkpoint};const seen=new Set<string|null>();
 while(!state.complete){
  signal?.throwIfAborted();if(state.page>=policy.maxPages||seen.has(state.cursor))throw Error('Feed page limit or cursor cycle');
  seen.add(state.cursor);
  const timeout=AbortSignal.timeout(policy.timeoutMs),combined=signal?AbortSignal.any([signal,timeout]):timeout;
  const page=await transport.read(state.cursor,combined);combined.throwIfAborted();
  if(!page||!Array.isArray(page.rows)||page.rows.length>500||!cursorValid(page.nextCursor)||page.nextCursor!==null&&(seen.has(page.nextCursor)||!page.rows.length)||state.rows+page.rows.length>policy.maxRows)throw Error('Invalid feed page');
  const next={cursor:page.nextCursor,page:state.page+1,rows:state.rows+page.rows.length,complete:page.nextCursor===null};
  // The supplied commit must atomically persist the governed page and checkpoint; a retry uses the same key.
  await commit(page.rows,next,feedPageKey(policy,state.cursor));state=next;
 }
 return state;
}
