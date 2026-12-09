// Test entry only, served exclusively in the browser-test Vite mode.
import {createRoot} from 'react-dom/client';
import type {User} from 'oidc-client-ts';
import {Workspace} from '../../src/Workspace';
import {fixtureBootstrap,fixtureToken} from '../../src/lib/synthetic/workspace';
const role=new URLSearchParams(location.search).get('role')??'county';
const data=fixtureBootstrap(role),context=data.contexts[0];
const user={access_token:fixtureToken} as User;
createRoot(document.getElementById('root')!).render(<Workspace user={user} data={data} context={context} onSwitch={()=>{}} onLogout={()=>{document.body.textContent='Signed out'}} onRefresh={()=>location.reload()}/>);
