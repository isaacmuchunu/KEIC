// Test entry only. Not included in production Vite index/build.
import {createRoot} from 'react-dom/client';
import type {User} from 'oidc-client-ts';
import {Workspace} from '../../src/Workspace';
import type {Bootstrap,Context,Area} from '../../src/types';
const roots:Record<string,Area>={national:{id:'kenya',name:'Kenya',code:'DEMO-KE',tier:'NATIONAL'},county:{id:'kiambu',name:'Kiambu',code:'DEMO-22',tier:'COUNTY'},subcounty:{id:'kikuyu',name:'Kikuyu',code:'DEMO-KIKUYU',tier:'SUBCOUNTY'},tsc:{id:'kiambu',name:'Kiambu',code:'DEMO-22',tier:'COUNTY'}};
const role=new URLSearchParams(location.search).get('role')??'county';
const root=roots[role]??roots.county;
const context:Context={id:role,role:'DEMO-'+role.toUpperCase(),roleName:role==='tsc'?'TSC County Director':role==='national'?'National officer':role==='county'?'County Director of Education':'Sub-County Director of Education',organisation:'DEMO-MOE',organisationName:'Synthetic organisation',root,grants:[{domain:role==='tsc'?'WORKFORCE':'LEARNERS',purpose:'DEMO',permissions:['indicator:geographic:read','source:read']}],validUntil:null};
const data:Bootstrap={actorId:'test-only',contexts:[context],periods:[{id:'p',code:'DEMO-TERM',year:2026,term:1,startsAt:'2026-01-01',endsAt:'2026-04-01'}],publications:[{version:1,createdAt:'2026-02-01'},{version:2,createdAt:'2026-03-01'}],metrics:[{code:'reported_enrolment',domain:'LEARNERS',unit:'learners',version:1,description:'Reported enrolment',dimensions:[]},{code:'attendance_rate',domain:'LEARNERS',unit:'percent',version:1,description:'Attendance',dimensions:[]},{code:'teacher_coverage',domain:'WORKFORCE',unit:'percent',version:1,description:'Staffing coverage',dimensions:['staffCategory','measureUnit'],requiredDimensions:['staffCategory','measureUnit']}],synthetic:true};
const user={access_token:'browser-test-only'} as User;
createRoot(document.getElementById('root')!).render(<Workspace user={user} data={data} context={context} onSwitch={()=>{}} onLogout={()=>{document.body.textContent='Signed out'}} onRefresh={()=>location.reload()}/>);
