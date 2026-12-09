import {StrictMode,useEffect,useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import type {User} from 'oidc-client-ts';
import {LayoutDashboard,MapPinned,Users,ContactRound,BookOpen,Building2,Monitor,ShieldCheck,ClipboardList,Database,ChevronRight,ArrowLeft,LogOut,Menu,X,RefreshCw,LockKeyhole,Globe2,MapPin,AlertCircle,SlidersHorizontal,FileChartColumn,PanelTop,School,CheckCircle2} from 'lucide-react';
import {initialise,signIn,signOut,configured,manager} from './auth';
import {ApiError} from './lib/api/http';
import {workspaceRepository} from './lib/api/workspace';
import type {Bootstrap,Context,Grant,Metric,Report,Area,Query,Stats,Domain} from './types';
import {scopeLabels,domainLabels,grantKey,grantFor,initialGrant,metricChoices,firstMetric,drillAllowed,queryKey,visibleReport} from './scope.mjs';
import {ScopeMap,colour} from './Map';
import {SectionView,allowedSections,sectionNames,type Section} from './Sections';
import './style.css';
import {Workspace} from './Workspace';
const domainIcons={LEARNERS:Users,WORKFORCE:ContactRound,LEARNING:BookOpen,INFRASTRUCTURE:Building2,ICT:Monitor};
const human=(x:string)=>x.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const number=(x:number)=>new Intl.NumberFormat('en-KE').format(x);
const value=(s:Stats)=>s.value===null?'—':new Intl.NumberFormat('en-KE',{maximumFractionDigits:s.unit==='percent'?1:2}).format(Number(s.value))+(s.unit==='percent'?'%':'');
const defaults=(m:Metric|undefined)=>Object.fromEntries((m?.requiredDimensions??[]).map(k=>[k,k==='measureUnit'?'HEADCOUNT':'']));
const expired=(e:unknown)=>e instanceof ApiError&&e.status===401;
function Brand(){return <div className="brand"><div className="brand-mark"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4 7 16 2 28 7v19l-12 5L4 26Z" stroke="currentColor" strokeWidth="1.5"/><path d="M9 22v-8h3v8m3 0V8h3v14m3 0v-5h3v5" stroke="#54c3c6" strokeWidth="2"/><path d="M8 25h16" stroke="currentColor"/></svg></div><b>KEIC</b></div>}
function Login({message,onLogin}:{message:string;onLogin:()=>void}){return <main className="login"><section className="login-visual"><Brand/><div><span className="eyebrow">EDUCATION INTELLIGENCE</span><h1>Evidence for better<br/>education decisions.</h1><p>Geographic intelligence, early warning and governed intervention management.</p><div className="login-art"><Globe2 size={124} strokeWidth={.6}/><div><ShieldCheck size={30}/><strong>Authorised workspaces</strong><small>Organisation · jurisdiction · purpose</small></div></div></div><small>Basic education · Synthetic development environment</small></section><section className="login-form"><div><LockKeyhole size={32}/><h2>Sign in to KEIC</h2><p>Use your authorised organisation account. Your assigned role and jurisdiction determine your workspace.</p>{message&&<div role="alert" className="notice">{message}</div>}<button className="primary" disabled={!configured} onClick={onLogin}>Continue with organisation account <ChevronRight size={16}/></button>{!configured&&<p className="muted">OIDC configuration is required. No local password or role impersonation is available.</p>}</div></section></main>}
function Empty({title,text}:{title:string;text:string}){return <div className="empty"><AlertCircle size={24}/><h3>{title}</h3><p>{text}</p></div>}
function ContextChooser({contexts,onChoose,onLogout}:{contexts:Context[];onChoose:(c:Context)=>void;onLogout:()=>void}){return <main className="choose"><Brand/><section className="panel"><h1>Select an authorised workspace</h1><p className="muted">Each assignment is independent. Choose the organisation and jurisdiction you are working under.</p>{contexts.map(c=><button className="context-card" key={c.id} onClick={()=>onChoose(c)}><MapPin size={21}/><div><strong>{c.root.name}</strong><small>{c.roleName} · {c.organisationName} · {scopeLabels[c.root.tier]}</small></div><ChevronRight size={17}/></button>)}{!contexts.length&&<Empty title="No analytical workspace assigned" text="Contact your administrator to obtain the appropriate assignment and domain permissions."/>}<button className="secondary" onClick={onLogout}><LogOut size={16}/> Sign out</button></section></main>}
function App(){
 const [user,setUser]=useState<User|null>(null),[initialising,setInitialising]=useState(true),[error,setError]=useState(''),[data,setData]=useState<Bootstrap|null>(null),[contextId,setContextId]=useState(''),[refresh,setRefresh]=useState(0);
 const init=useRef(false);
 useEffect(()=>{if(init.current)return;init.current=true;initialise().then(setUser).catch(()=>setError('Sign-in could not be completed. Please try again.')).finally(()=>setInitialising(false));},[]);
 function logout(){setData(null);setContextId('');setUser(null);void signOut().catch(()=>setError('Local session ended; identity-provider sign-out could not be confirmed.'))}
 useEffect(()=>{if(!user)return;const handler=()=>logout();manager?.events.addAccessTokenExpired(handler);return()=>manager?.events.removeAccessTokenExpired(handler);},[user]);
 useEffect(()=>{setData(null);setContextId('');if(!user)return;const ac=new AbortController();workspaceRepository(user.access_token).contexts(ac.signal).then(d=>{if(ac.signal.aborted)return;if(d.synthetic!==true)throw Error();setData(d);if(d.contexts.length===1)setContextId(d.contexts[0].id)}).catch(e=>{if(ac.signal.aborted)return;if(expired(e)){logout();return}setError(e instanceof ApiError?e.message:'Could not load authorised workspaces.');});return()=>ac.abort();},[user,refresh]);
 if(initialising)return <div className="loading full">Loading KEIC…</div>;
 if(!user)return <Login message={error} onLogin={()=>void signIn().catch(()=>setError('Unable to reach the identity provider.'))}/>;
 if(!data)return <main className="choose"><Brand/><section className="panel">{error?<Empty title="Workspace unavailable" text={error}/>:<div className="loading">Loading authorised assignments…</div>}<button className="secondary" onClick={()=>{setError('');setRefresh(x=>x+1)}}>Retry</button><button className="secondary" onClick={logout}>Sign out</button></section></main>;
 const context=data.contexts.find(c=>c.id===contextId);
 if(!context)return <ContextChooser contexts={data.contexts} onChoose={c=>setContextId(c.id)} onLogout={logout}/>;
 return <Workspace key={context.id} user={user} data={data} context={context} onSwitch={()=>setContextId('')} onLogout={logout} onRefresh={()=>{setError('');setRefresh(x=>x+1)}}/>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>);
