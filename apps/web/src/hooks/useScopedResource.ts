import {useEffect,useRef,useState} from 'react';
import {ApiError} from '../lib/api/http';
type State<T>={key:string;data?:T;error?:string};
export function useScopedResource<T>(key:string,enabled:boolean,load:(signal:AbortSignal)=>Promise<T>,onLogout:()=>void){
 const [revision,setRevision]=useState(0);
 const [state,setState]=useState<State<T>|null>(null);
 const loader=useRef(load),logout=useRef(onLogout);
 loader.current=load;logout.current=onLogout;
 const requestKey=JSON.stringify([key,revision]);
 useEffect(()=>{
  if(!enabled){setState(null);return;}
  const ac=new AbortController();
  loader.current(ac.signal).then(data=>{
   if(!ac.signal.aborted)setState({key:requestKey,data});
  }).catch(e=>{
   if(ac.signal.aborted)return;
   if(e instanceof ApiError&&e.status===401){logout.current();return;}
   setState({key:requestKey,error:e instanceof ApiError?e.message:'Unable to load the authorised record.'});
  });
  return ()=>ac.abort();
 },[requestKey,enabled]);
 const current=enabled&&state?.key===requestKey?state:null;
 return {data:current?.data,error:current?.error,loading:enabled&&!current,reload:()=>setRevision(v=>v+1)};
}
