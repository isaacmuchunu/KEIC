import {useEffect,useRef,useState} from 'react';
import {ApiError} from '../lib/api/http';
export function useConfirmedMutation(onLogout:()=>void){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const pending=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 async function execute<T>(write:()=>Promise<T>,onSuccess:(result:T)=>void,onSettled?:()=>void){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');setMessage('');
  try{const result=await write();if(alive.current){setMessage('Decision recorded by the server.');onSuccess(result);}}
  catch(e){if(alive.current){if(e instanceof ApiError&&e.status===401){onLogout();return;}setError(e instanceof ApiError?e.message:'Result unconfirmed. Review the current server records before submitting again.');}}
  finally{pending.current=false;if(alive.current){setBusy(false);onSettled?.();}}
 }
 return {busy,error,message,execute};
}
