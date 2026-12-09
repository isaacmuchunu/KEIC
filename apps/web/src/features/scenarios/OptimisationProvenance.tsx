import {Panel} from '../../components/Panel';
import {kes,number,percent} from './format';
import type {ScenarioDetail} from './types';
export function OptimisationProvenance({value:v}:{value:NonNullable<NonNullable<ScenarioDetail['content']>['optimisation']>}){
 const p=v.policy;
 return <Panel title="Allocation solver provenance" description="Original constraints are frozen and recomputed before independent review."><div className="p-4"><dl className="m-0 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">{[['Budget ceiling',kes(p.budgetKes)],['New-unit cap',number(p.maxAddedUnits)],['Transfer cap',number(p.maxTransferredUnits)],['Cost per added unit',kes(p.unitCostKes)],['Transfer unit cost',kes(p.transferCostKes)],['Demand change',percent(p.growthBps)],['Adverse demand',percent(p.growthStressBps)],['Cost stress',percent(p.costStressBps)]].map(([k,x])=><div key={k}><dt className="text-xs text-keic-muted">{k}</dt><dd className="m-0 font-semibold tabular-nums">{x}</dd></div>)}</dl><p className="mt-4 text-xs text-keic-muted">Solver {v.policyVersion} · Uniform unit costs; absolute-deficit balancing, not approved equity criteria.</p><p className="mt-2 break-all font-mono text-xs">Proposal digest: {v.proposalDigest}</p></div></Panel>
}
