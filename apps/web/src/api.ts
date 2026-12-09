export class ApiError extends Error{constructor(public status:number){super(status===401?'Session expired. Sign in again.':status===403||status===404?'This workspace or data is no longer available to your assignment.':status===503?'Data service unavailable. Try again.':'Request failed. Review the selected filters or try again.');}}
const base=(import.meta.env.VITE_API_BASE||'/api/v1').replace(/\/$/,'');
export async function api<T>(token:string,path:string,signal?:AbortSignal):Promise<T>{
 const res=await fetch(base+path,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'omit',signal});
 if(!res.ok)throw new ApiError(res.status);
 return res.json() as Promise<T>;
}
export function params(q:object){return new URLSearchParams(Object.entries(q).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>[k,String(v)])).toString();}
