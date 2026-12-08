import {Prisma} from '@prisma/client';
type Row={id:string;statistics:{value:string|null;status:string}};
/** Descriptive observed-value percentile, tie-aware; not a performance ranking. */
export function peerDistribution(rows:readonly Row[]){
 const peers=rows.filter(r=>r.statistics.status==='AVAILABLE'&&r.statistics.value!==null).map(r=>({id:r.id,value:new Prisma.Decimal(r.statistics.value!)})).sort((a,b)=>a.value.cmp(b.value)||a.id.localeCompare(b.id));
 const n=peers.length;
 if(n<3)return {status:'INSUFFICIENT_PEERS',peerCount:n,median:null,items:[]};
 const middle=Math.floor(n/2),median=n%2?peers[middle].value:peers[middle-1].value.plus(peers[middle].value).div(2);
 const items=[];let start=0;
 while(start<n){let end=start+1;while(end<n&&peers[end].value.eq(peers[start].value))end++;
  const percentile=new Prisma.Decimal(start).plus(new Prisma.Decimal(end-start).div(2)).mul(100).div(n).toFixed(4);
  for(let i=start;i<end;i++)items.push({id:peers[i].id,value:peers[i].value.toFixed(6),observedValuePercentile:percentile});
  start=end;
 }
 return {status:'AVAILABLE',peerCount:n,median:median.toFixed(6),items};
}
