import {UserManager,WebStorageStateStore,InMemoryWebStorage,type User} from 'oidc-client-ts';
const authority=import.meta.env.VITE_OIDC_AUTHORITY,clientId=import.meta.env.VITE_OIDC_CLIENT_ID;
export const configured=typeof authority==='string'&&authority.startsWith('https://')&&Boolean(clientId);
const storage=new WebStorageStateStore({store:new InMemoryWebStorage()});
export const manager=configured?new UserManager({authority,client_id:clientId,redirect_uri:location.origin+'/auth/callback',post_logout_redirect_uri:location.origin+'/',response_type:'code',scope:import.meta.env.VITE_OIDC_SCOPE||'openid profile',userStore:storage,stateStore:new WebStorageStateStore({store:sessionStorage}),automaticSilentRenew:false,monitorSession:false,loadUserInfo:false}):null;
export async function initialise():Promise<User|null>{
 if(!manager)return null;
 if(location.pathname==='/auth/callback'){
  try{return await manager.signinRedirectCallback();}finally{history.replaceState(null,'','/');}
 }
 const user=await manager.getUser();return user&&!user.expired?user:null;
}
export async function signIn(){if(!manager)throw Error('Identity provider not configured');await manager.signinRedirect();}
export async function signOut(){if(!manager)return;const user=await manager.getUser();await manager.removeUser();if(user?.id_token)await manager.signoutRedirect({id_token_hint:user.id_token});}
