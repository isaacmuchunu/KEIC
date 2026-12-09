import {OperationsCentre} from './features/enterprise/OperationsCentre';
import {InstitutionIdentity} from './features/enterprise/InstitutionIdentity';
import {groupModules} from './lib/enterprise-navigation.mjs';
import {AreaComparison} from './features/analytics/AreaComparison';
import {StrictMode,useEffect,useState,useRef} from 'react';
import type {User} from 'oidc-client-ts';
import {LayoutDashboard,MapPinned,Users,ContactRound,BookOpen,Building2,Monitor,ShieldCheck,ClipboardList,Database,ChevronRight,ArrowLeft,LogOut,Menu,X,RefreshCw,LockKeyhole,Globe2,MapPin,AlertCircle,SlidersHorizontal,FileChartColumn,PanelTop,School,CheckCircle2} from 'lucide-react';
import {ApiError} from './lib/api/http';
import {workspaceRepository} from './lib/api/workspace';
import type {Bootstrap,Context,Grant,Metric,Report,Area,Query,Stats,Domain} from './types';
import {scopeLabels,domainLabels,grantKey,grantFor,initialGrant,metricChoices,firstMetric,drillAllowed,queryKey,visibleReport} from './scope.mjs';
import {colour} from './lib/map-colours';
import {ScopedMap} from './features/analytics/ScopedMap';
import {ExportButton} from './features/analytics/ExportButton';
import {DashboardFilters} from './features/analytics/DashboardFilters';
import {TrendPanel} from './features/analytics/TrendPanel';
import {SectionView,allowedSections,sectionNames,type Section} from './Sections';
import './style.css';
const domainIcons={LEARNERS:Users,WORKFORCE:ContactRound,LEARNING:BookOpen,INFRASTRUCTURE:Building2,ICT:Monitor};
const human=(x:string)=>x.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const number=(x:number)=>new Intl.NumberFormat('en-KE').format(x);
const value=(s:Stats)=>s.value===null?'—':new Intl.NumberFormat('en-KE',{maximumFractionDigits:s.unit==='percent'?1:2}).format(Number(s.value))+(s.unit==='percent'?'%':'');
const defaults=(m:Metric|undefined)=>Object.fromEntries((m?.requiredDimensions??[]).map(k=>[k,k==='measureUnit'?'HEADCOUNT':'']));
const expired=(e:unknown)=>e instanceof ApiError&&e.status===401;
function Brand(){return <div className="brand"><div className="brand-mark"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4 7 16 2 28 7v19l-12 5L4 26Z" stroke="currentColor" strokeWidth="1.5"/><path d="M9 22v-8h3v8m3 0V8h3v14m3 0v-5h3v5" stroke="#54c3c6" strokeWidth="2"/><path d="M8 25h16" stroke="currentColor"/></svg></div><b>KEIC</b></div>}
function Empty({title,text}:{title:string;text:string}){return <div className="empty"><AlertCircle size={24}/><h3>{title}</h3><p>{text}</p></div>}
export function Workspace({user,data,context,onSwitch,onLogout,onRefresh}:{user:User;data:Bootstrap;context:Context;onSwitch:()=>void;onLogout:()=>void;onRefresh:()=>void}){
 const g0=initialGrant(context);
 const m0=g0?firstMetric(data.metrics,g0):undefined;
 const [grantId,setGrantId]=useState(g0?grantKey(g0):'');
 const [metricCode,setMetricCode]=useState(m0?.code??'');
 const [dimensions,setDimensions]=useState<Record<string,string>>(defaults(m0));
 const [period,setPeriod]=useState(data.periods[0]?.id??'');
 const [geometryMode,setGeometryMode]=useState<'FULL'|'NONE'>('FULL');
 const [publication,setPublication]=useState(data.publications[0]?.version??0);
 const [trail,setTrail]=useState<Area[]>([context.root]);
 const [state,setState]=useState<{key:string;report:Report}|null>(null);
 const [error,setError]=useState<{key:string;message:string}|null>(null);
 const [page,setPage]=useState<'overview'|'centre'|Section>('overview');
 const [retry,setRetry]=useState(0),[menu,setMenu]=useState(false),[tab,setTab]=useState<'overview'|'details'>('overview'),[search,setSearch]=useState('');
 const grant=grantFor(context,grantId),metric=data.metrics.find(m=>m.code===metricCode&&m.domain===grant?.domain),root=trail.at(-1)!;
 const filtered=Object.fromEntries(Object.entries(dimensions).filter(([k,v])=>metric?.dimensions.includes(k)&&v.trim()).map(([k,v])=>[k,v.trim()]));
 const sections=root.tier==='INSTITUTION'&&context.root.tier!=='INSTITUTION'?[]:allowedSections(context,grant);
 const openSection=(section:Section)=>{if(!sections.includes(section))return;if(section==='administration'||section==='activity')up(0);setPage(section);setMenu(false)};
 const ready=page==='overview'&&!!grant&&grant.permissions.includes(context.root.tier==='INSTITUTION'?'indicator:read':'indicator:geographic:read')&&!!metric&&!!period&&!!publication&&(metric.requiredDimensions??[]).every(k=>filtered[k]);
 const q:Query={geometryMode,rootId:root.id,periodId:period,publicationVersion:publication,domain:grant?.domain??'LEARNERS',purpose:grant?.purpose??'',metric:metricCode,dimensions:JSON.stringify(filtered)};
 const key=queryKey(context.id,q),report=ready?visibleReport(state,key):null;
 const requestError=error?.key===key?error.message:null;
 useEffect(()=>{
  setState(null);setError(null);if(!ready)return;
  const controller=new AbortController();
  workspaceRepository(user.access_token).report(context.id,q,controller.signal).then(r=>{
   if(controller.signal.aborted)return;
   if(r.root.id!==q.rootId||r.synthetic!==true)throw Error('Unexpected workspace response');
   setState({key,report:r});
  }).catch(e=>{if(controller.signal.aborted)return;if(expired(e)){onLogout();return}setError({key,message:e instanceof ApiError?e.message:'Unable to load the authorised report.'});});
  return()=>controller.abort();
 },[key,ready,retry,user.access_token]);
 const chooseGrant=(g:Grant)=>{const m=firstMetric(data.metrics,g);setGrantId(grantKey(g));setMetricCode(m?.code??'');setDimensions(defaults(m));setTrail([context.root]);setPage('overview');setSearch('');setMenu(false)};

 const chooseMetric=(code:string)=>{setMetricCode(code);setDimensions(defaults(data.metrics.find(m=>m.code===code)))};
 const drill=(id:string)=>{if(!drillAllowed(report,id)||report?.kind!=='GEOGRAPHIC')return;const item=report.items.find(i=>i.id===id)!;setTrail(t=>[...t,{id:item.id,code:item.code,name:item.name,tier:item.tier}]);setSearch('');setTab('overview')};
 const up=(i:number)=>{setTrail(t=>t.slice(0,i+1));setSearch('')};
 const sidebarRef=useRef<HTMLElement>(null),menuButtonRef=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!menu)return;
  const sidebar=sidebarRef.current;if(!sidebar)return;
  const mobile=window.matchMedia('(max-width:800px)');
  const closeOnResize=()=>{if(!mobile.matches)setMenu(false)};
  const tabbables=()=>Array.from(sidebar.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),[tabindex="0"]')).filter(el=>el.getClientRects().length>0);
  sidebar.querySelector<HTMLElement>('.mobile-close')?.focus();
  const keydown=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();setMenu(false);return;}
   if(e.key==='Tab'){const items=tabbables(),first=items[0],last=items.at(-1);if(!first||!last)return;if(e.shiftKey&&(document.activeElement===first||!sidebar.contains(document.activeElement))){e.preventDefault();last.focus();}else if(!e.shiftKey&&(document.activeElement===last||!sidebar.contains(document.activeElement))){e.preventDefault();first.focus();}}
  };
  document.addEventListener('keydown',keydown);mobile.addEventListener('change',closeOnResize);
  return()=>{document.removeEventListener('keydown',keydown);mobile.removeEventListener('change',closeOnResize);if(mobile.matches)menuButtonRef.current?.focus();};
 },[menu]);
 const grantedDomains=[...new Set(context.grants.map(g=>g.domain))];
 const rows=report?.kind==='GEOGRAPHIC'?report.items.filter(i=>i.name.toLowerCase().includes(search.toLowerCase())):[];
 const s=report?.total;
 return <div className="shell"><a className="skip" href="#content" tabIndex={menu?-1:undefined}>Skip to dashboard</a>{menu&&<button className="scrim" tabIndex={-1} aria-label="Close menu" onClick={()=>setMenu(false)}/>}<aside ref={sidebarRef} id="workspace-navigation" role={menu?"dialog":undefined} aria-modal={menu?true:undefined} className={menu?'sidebar open':'sidebar'} aria-label="Workspace navigation"><Brand/><button className="mobile-close" aria-label="Close navigation" onClick={()=>setMenu(false)}><X size={19}/></button><div className="workspace-label"><span>AUTHORISED WORKSPACE</span><strong>{context.root.name}</strong><small>{context.roleName}</small>{data.contexts.length>1&&<button onClick={onSwitch}>Switch workspace <ChevronRight size={13}/></button>}</div><div className="nav-group">COMMAND CENTRE</div><button className={'nav '+(page==='overview'?'active':'')} aria-current={page==='overview'?'page':undefined} onClick={()=>{setPage('overview');up(0);setMenu(false)}}><LayoutDashboard size={17}/>{scopeLabels[context.root.tier]} overview</button><button className={'nav '+(page==='centre'?'active':'')} aria-current={page==='centre'?'page':undefined} onClick={()=>{up(0);setPage('centre');setMenu(false)}}><PanelTop size={17}/>Operations centre</button><div className="nav-group">INTELLIGENCE</div>{grantedDomains.map(d=>{const Icon=domainIcons[d];return <button key={d} className={'nav '+(d===grant?.domain?'selected':'')} onClick={()=>chooseGrant(context.grants.find(g=>g.domain===d)!)}><Icon size={17}/>{domainLabels[d]}</button>})}{groupModules(sections).map(g=><div className="enterprise-nav-group" key={g.name}><div className="nav-group">{g.name.toUpperCase()}</div>{g.items.map(id=>{const s=id as Section;const Icon=s==='priority'?AlertCircle:s==='interventions'||s==='qa'?ClipboardList:s==='scenarios'?SlidersHorizontal:s==='reports'||s==='forecast'?FileChartColumn:Database;return <button className={'nav '+(page===s?'active':'')} aria-current={page===s?'page':undefined} key={s} onClick={()=>openSection(s)}><Icon size={17}/>{sectionNames[s]}</button>})}</div>)}<div className="sidebar-bottom"><ShieldCheck size={17}/><div>Assignment-scoped access<small>Development environment</small></div></div></aside>
 <div className="main" inert={menu}><header className="topbar"><button ref={menuButtonRef} className="icon-button mobile-menu" aria-expanded={menu} aria-controls="workspace-navigation" aria-label="Open navigation" onClick={()=>setMenu(true)}><Menu size={21}/></button><div className="header-crumb"><span>KEIC</span><ChevronRight size={13}/><strong>{scopeLabels[context.root.tier]} workspace</strong></div><div className="account"><span className="avatar">{context.roleName.slice(0,2).toUpperCase()}</span><div><b>{context.roleName}</b><small>{context.organisationName}</small></div><button className="icon-button" title="Sign out" aria-label="Sign out" onClick={onLogout}><LogOut size={18}/></button></div></header>
 <main id="content" tabIndex={-1} className="content"><div className="page-title"><div><div className="eyebrow">BASIC EDUCATION INTELLIGENCE</div><h1>{page==='overview'?scopeLabels[root.tier]+' intelligence overview':page==='centre'?'Operations centre':sectionNames[page]}</h1><p>{root.name} · {domainLabels[grant?.domain??'LEARNERS']}</p></div><div className="page-actions"><span className="environment">SYNTHETIC</span><button className="secondary" onClick={onRefresh}><RefreshCw size={15}/> Refresh access</button></div></div>
 <div className="scope-trail"><MapPin size={15}/>{trail.map((a,i)=><span key={a.id}>{i>0&&<ChevronRight size={13}/>}<button disabled={i===trail.length-1} onClick={()=>up(i)}>{a.name}</button></span>)}</div>
 <DashboardFilters {...{data,context,grant,grantId,metric,metricCode,page,period,publication,geometryMode,dimensions,chooseGrant,chooseMetric,setPeriod,setPublication,setGeometryMode,setDimensions}}/>
 {page==='centre'&&grant?<OperationsCentre key={JSON.stringify([context.id,grantId])} context={context} grant={grant} sections={sections} q={q} token={user.access_token} onLogout={onLogout} onOpen={openSection} onOverview={()=>setPage('overview')}/>:page!=='overview'&&page!=='centre'&&grant?<SectionView section={page} context={context} grant={grant} q={q} token={user.access_token} periods={data.periods} onLogout={onLogout}/>:!ready?<Empty title="Select report parameters" text={data.publications.length?'Complete the required measurement dimensions to load the selected indicator.':'No published synthetic data is available.'}/>:requestError?<div className="panel"><Empty title="Report unavailable" text={requestError}/><div className="center"><button className="secondary" onClick={()=>setRetry(x=>x+1)}>Retry</button></div></div>:!report?<div className="panel loading" role="status"><RefreshCw size={23}/> Loading authorised intelligence…</div>:<>
 <section className="kpis">{[[human(metricCode),value(s!),s!.status],[ 'Reporting institutions',number(s!.reportingInstitutions),'With valid measurements'],['Expected institutions',number(s!.expectedInstitutions),'Draft eligibility'],['Reporting coverage',s!.coveragePercent===null?'—':Number(s!.coveragePercent).toFixed(1)+'%','Institution reporting only']].map((k,i)=><article key={i} className="kpi"><span>{k[0]}</span><strong>{k[1]}</strong><small>{human(k[2])}</small></article>)}</section>
 {report.kind==='GEOGRAPHIC'?<><section className="panel explorer"><div className="panel-heading"><div><h2>{scopeLabels[root.tier]} geographic intelligence</h2><p>{metric?.description}</p></div>{trail.length>1&&<button className="secondary" onClick={()=>up(trail.length-2)}><ArrowLeft size={15}/> Back</button>}</div><div className="explorer-grid"><ScopedMap report={report} onDrill={drill}/><div className="profile"><div className="profile-head"><span className="eyebrow">{scopeLabels[root.tier].toUpperCase()} PROFILE</span><h2>{root.name}</h2><span className="muted">{scopeLabels[report.groupBy]} register · {report.items.length} entries</span></div><div className="tabs"><button className={tab==='overview'?'on':''} onClick={()=>setTab('overview')}>Overview</button><button className={tab==='details'?'on':''} onClick={()=>setTab('details')}>Reporting detail</button></div><div className="profile-body"><div className="metric-callout"><span>{human(metricCode)}</span><strong>{value(s!)}</strong><small>{human(s!.status)}</small></div>{tab==='overview'?<><div className="stat"><span>Reporting institutions</span><b>{number(s!.reportingInstitutions)}</b></div><div className="stat"><span>Expected institutions</span><b>{number(s!.expectedInstitutions)}</b></div><div className="stat"><span>Unmapped institutions</span><b>{number(report.unmappedInstitutionCount)}</b></div></>:<><div className="stat"><span>Numerator</span><b>{s!.numerator??'—'}</b></div><div className="stat"><span>Denominator</span><b>{s!.denominator??'—'}</b></div><div className="stat"><span>Missing measurement rows</span><b>{s!.missingMeasureRows}</b></div></>}<div className="coverage-track"><div style={{width:Math.max(0,Math.min(100,Number(s!.coveragePercent??0)))+'%'}}/></div><p className="muted small">Missing reporting is not zero performance. {s!.reason?human(s!.reason):''}</p><div className="notice">Geographic boundaries never confer access. Provisional or missing geometry is identified separately.</div></div></div></div></section>
 <AreaComparison key={key} report={report}/>
 <section className="panel register"><div className="panel-heading"><div><h2>{scopeLabels[report.groupBy]} register</h2><p>Authorised areas only · select an area to drill down</p></div><input className="search" aria-label="Search authorised areas" placeholder="Search area" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="table-scroll"><table><thead><tr><th>Area</th><th>Reporting / expected</th><th>Indicator</th><th>Data status</th><th>Geometry</th><th></th></tr></thead><tbody>{rows.map(i=><tr key={i.id}><td><span className="table-dot" style={{background:colour(i.statistics.value,report.legend.breaks)}}/>{i.name}</td><td>{i.statistics.reportingInstitutions} / {i.statistics.expectedInstitutions}</td><td className="numeric">{value(i.statistics)}</td><td>{human(i.statistics.status)}</td><td>{human(i.geometryStatus)}</td><td>{(i.drillable||i.tier==='INSTITUTION')&&<button className="text-button" onClick={()=>drill(i.id)} aria-label={'Explore '+i.name}>Explore <ChevronRight size={14}/></button>}</td></tr>)}</tbody></table>{!rows.length&&<Empty title="No areas to display" text="There are no matching authorised areas in this register."/>}</div></section></>:<section className="panel"><div className="panel-heading"><h2><School size={19}/> Institution profile</h2></div><div className="profile-body"><h3>{report.root.name}</h3><p className="muted small">{report.root.code} · {metric?.description}</p><div className="school-summary"><div className="metric-callout"><span>{human(metricCode)}</span><strong>{value(s!)}</strong><small>{human(s!.status)}</small></div><div><div className="stat"><span>Reporting institutions</span><b>{s!.reportingInstitutions} / {s!.expectedInstitutions}</b></div><div className="stat"><span>Numerator</span><b>{s!.numerator??'—'}</b></div><div className="stat"><span>Denominator</span><b>{s!.denominator??'—'}</b></div><div className="stat"><span>Missing measure rows</span><b>{s!.missingMeasureRows}</b></div></div></div>{s!.reason&&<p className="notice">{human(s!.reason)}</p>}<div className="notice">This profile contains only the selected institution’s authorised indicator. No wider map is requested.</div></div></section>}
 {report.kind==='INSTITUTION'&&grant&&<InstitutionIdentity context={context} grant={grant} q={q} school={report.root} token={user.access_token} onLogout={onLogout}/>}<div className="mt-4 flex flex-col gap-4">{grant?.permissions.includes('report:export')&&<ExportButton key={key} assignmentId={context.id} q={q} token={user.access_token} onLogout={onLogout}/>}<TrendPanel key={key} assignmentId={context.id} q={q} token={user.access_token} periods={data.periods} onLogout={onLogout}/></div><p className="footnote">Synthetic indicators; draft measurement definitions. {report.kind==='GEOGRAPHIC'?report.disclaimer:'Institution-scoped report.'} Detailed source freshness and interventions are separate workspaces.</p></>}
 </main></div></div>
}
