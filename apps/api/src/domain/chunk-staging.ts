import {createHash} from 'node:crypto';
// Planning primitive for a normalized, ordered file stream. Publication remains an independent workflow.
export interface ChunkCheckpoint{nextRow:number;nextChunk:number;complete:boolean}
export async function stageChunks<T>(rows:AsyncIterable<T>,fileHash:string,checkpoint:ChunkCheckpoint,stage:(rows:readonly T[],key:string,next:ChunkCheckpoint)=>Promise<void>,maxRows=1000000):Promise<ChunkCheckpoint>{
 if(!/^[a-f0-9]{64}$/.test(fileHash)||!Number.isSafeInteger(maxRows)||maxRows<1||maxRows>1000000||!Number.isSafeInteger(checkpoint.nextRow)||checkpoint.nextRow<0||checkpoint.nextRow>maxRows||!Number.isSafeInteger(checkpoint.nextChunk)||checkpoint.nextChunk<0||typeof checkpoint.complete!=='boolean'||(!checkpoint.complete&&checkpoint.nextRow!==checkpoint.nextChunk*500))throw Error('Invalid file checkpoint');
 if(checkpoint.complete)return {...checkpoint};
 let state={...checkpoint},index=0,buffer:T[]=[];
 const flush=async(complete:boolean)=>{
  const next={nextRow:index,nextChunk:state.nextChunk+(buffer.length?1:0),complete};
  const key=createHash('sha256').update(JSON.stringify([fileHash,state.nextChunk,complete])).digest('hex');
  await stage(buffer,key,next);state=next;buffer=[];
 };
 for await(const row of rows){
  if(index>=maxRows)throw Error('File row limit');
  if(index++<checkpoint.nextRow)continue;
  buffer.push(row);
  if(buffer.length===500)await flush(false);
 }
 if(index<checkpoint.nextRow||index===0)throw Error('Truncated or empty file');
 await flush(true);
 return state;
}
