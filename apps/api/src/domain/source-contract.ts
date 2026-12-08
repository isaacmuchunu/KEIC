import {Kind,kindDomain} from './import-validation';
type Dict=Record<string,unknown>;
const object=(v:unknown):v is Dict=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function contractErrors(schema:unknown,kind:Kind,payload:Dict):string[]{
 if(!object(schema)||!Array.isArray(schema.kinds)||!schema.kinds.includes(kind))return ['CONTRACT_KIND_NOT_ALLOWED'];
 // Closed, deliberately limited declarative schema dialect; no executable source code.
 if(!object(schema.payloadSchemas)||!object(schema.payloadSchemas[kind]))return ['CONTRACT_SCHEMA_MISSING'];
 const spec=schema.payloadSchemas[kind] as Dict;
 if(!object(spec.properties)||!Array.isArray(spec.required)||spec.additionalProperties!==false)return ['CONTRACT_SCHEMA_INVALID'];
 const props=spec.properties as Dict;
 if(spec.required.some(k=>typeof k!=='string'||!Object.hasOwn(props,k)))return ['CONTRACT_SCHEMA_INVALID'];
 const errors:string[]=[];
 for(const k of spec.required as string[])if(!Object.hasOwn(payload,k))errors.push('CONTRACT_REQUIRED_FIELD');
 for(const [k,v] of Object.entries(payload)){
 if(!Object.hasOwn(props,k)){errors.push('CONTRACT_UNKNOWN_FIELD');continue;}
 const rule=props[k];
 if(!object(rule)||!['integer','number','string','boolean'].includes(String(rule.type))){errors.push('CONTRACT_SCHEMA_INVALID');continue;}
 if(v===null&&rule.nullable===true)continue;
 const valid=rule.type==='integer'?typeof v==='number'&&Number.isSafeInteger(v):rule.type==='number'?typeof v==='number'&&Number.isFinite(v):typeof v===rule.type;
 if(!valid){errors.push('CONTRACT_TYPE');continue;}
 if(Array.isArray(rule.enum)&&!rule.enum.includes(v))errors.push('CONTRACT_ENUM');
 if(typeof v==='number'&&((typeof rule.minimum==='number'&&v<rule.minimum)||(typeof rule.maximum==='number'&&v>rule.maximum)))errors.push('CONTRACT_RANGE');
 if(typeof v==='string'&&((typeof rule.maxLength==='number'&&v.length>rule.maxLength)||(typeof rule.minLength==='number'&&v.length<rule.minLength)))errors.push('CONTRACT_LENGTH');
 }
 return [...new Set(errors)];
}
