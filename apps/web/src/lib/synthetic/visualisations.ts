import {fixtureReport} from './workspace';
export function comparisonFixture(){const r=fixtureReport('kenya',1000,'NONE');if(r.kind!=='GEOGRAPHIC'||!('items' in r)||!r.items)throw Error();return {...r,items:r.items.map((x,i)=>i?{...x,statistics:{...x.statistics,value:null,status:'SUPPRESSED',reason:'SMALL_COHORT'}}:x)};}
