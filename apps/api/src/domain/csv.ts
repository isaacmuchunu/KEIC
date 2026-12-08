// Bounded RFC 4180-style CSV parser. Fixed envelope; payload is a JSON object.
import {kindDomain,Kind} from './import-validation';
const header=['institutionId','periodId','kind','observedAt','payload'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseBatchCsv(input:string){
 if(input.length>180000||input.includes('\0'))throw Error('CSV_SIZE');
 const text=input.replace(/^\uFEFF/,'');const records:string[][]=[];
 let row:string[]=[],cell='',quoted=false,after=false;
 const finishCell=()=>{row.push(cell);cell='';after=false;if(row.length>5)throw Error('CSV_COLUMNS');};
 const finishRow=()=>{finishCell();records.push(row);row=[];if(records.length>501)throw Error('CSV_ROWS');};
 for(let i=0;i<text.length;i++){
 const c=text[i];
 if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;after=true;}}else cell+=c;continue;}
 if(c===','){finishCell();continue;}
 if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;finishRow();continue;}
 if(after)throw Error('CSV_QUOTE');
 if(c==='"'){if(cell.length)throw Error('CSV_QUOTE');quoted=true;}else cell+=c;
 }
 if(quoted)throw Error('CSV_QUOTE');
 if(cell.length||row.length||after)finishRow();
 if(records.length<2||records[0].join(',')!==header.join(','))throw Error('CSV_HEADER');
 return records.slice(1).map(r=>{
 if(r.length!==5)throw Error('CSV_COLUMNS');
 const [institutionId,periodId,kind,observedAt,raw]=r;
 if(!uuid.test(institutionId)||!uuid.test(periodId)||!Object.hasOwn(kindDomain,kind)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(observedAt)||!Number.isFinite(Date.parse(observedAt)))throw Error('CSV_ENVELOPE');
 const payload:unknown=JSON.parse(raw);
 if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('CSV_PAYLOAD');
 return {institutionId,periodId,kind:kind as Kind,observedAt,payload:payload as Record<string,unknown>};
 });
}
