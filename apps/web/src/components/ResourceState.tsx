import {AlertCircle,RefreshCw} from 'lucide-react';
export function ResourceState({error,onRetry,label='Loading authorised workspace…'}:{error?:string;onRetry:()=>void;label?:string}){
 return <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-keic border border-keic-border bg-white p-6 text-center text-sm text-keic-muted" role={error?'alert':'status'}>
  {error?<><AlertCircle size={22}/><span>{error}</span><button className="secondary" onClick={onRetry}>Reload</button></>:<><RefreshCw size={22}/>{label}</>}
 </div>;
}
