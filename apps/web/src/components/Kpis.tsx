export function Kpis({items}:{items:[string,string|number,string][]}){
 return <section className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">{items.map(([name,val,note])=>
  <article className="min-w-0 rounded-keic border border-keic-border bg-white p-4" key={name}>
   <span className="block text-xs text-keic-muted">{name}</span>
   <strong className="my-2 block break-words text-2xl font-semibold tabular-nums text-keic-navy">{val}</strong>
   <small className="text-xs text-keic-muted">{note}</small>
  </article>
 )}</section>;
}
