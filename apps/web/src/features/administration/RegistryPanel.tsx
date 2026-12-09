import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {human} from '../../lib/format';
import type {Administration} from './types';
export function RegistryPanel({data}:{data:Administration}){
 const [search,S]=useState('');
 return <div className="flex flex-col gap-4">
 <Panel title="Institution register" description="Current authorised institutional scope" actions={<input className="search" aria-label="Search institutions" placeholder="Search institutions" value={search} onChange={e=>S(e.target.value)}/>}>
 <div className="table-scroll"><table><thead><tr><th>Institution</th><th>Code</th><th>Offered levels</th></tr></thead><tbody>{data.institutions.filter(s=>[s.name,s.code].join(' ').toLowerCase().includes(search.toLowerCase())).map(s=><tr key={s.id}><td>{s.name}</td><td>{s.code}</td><td>{s.offeredLevels.map(l=>human(l.level)).join(', ')||'—'}</td></tr>)}</tbody></table></div>
 {!data.institutions.length&&<p className="p-4 text-sm text-keic-muted">No institutions in this scope.</p>}</Panel>
 <Panel title="Jurisdiction register"><div className="table-scroll"><table><thead><tr><th>Jurisdiction</th><th>Code</th><th>Tier</th></tr></thead><tbody>{data.jurisdictions.map(j=><tr key={j.id}><td>{j.name}</td><td>{j.code}</td><td>{human(j.tier)}</td></tr>)}</tbody></table></div></Panel>
 </div>;
}
