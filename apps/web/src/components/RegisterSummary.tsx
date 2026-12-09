export function RegisterSummary({items,bounded=false,label}:{items:{label:string;value:number}[];bounded?:boolean;label:string}){
 return <section aria-label={label}><div className="enterprise-summary">{items.map(i=><div key={i.label}><strong>{i.value}</strong><span>{i.label}</span></div>)}</div>{bounded&&<p className="small muted mt-2">Counts reflect the bounded register returned by the service, not the entire population.</p>}</section>;
}
