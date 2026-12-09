export const human=(v:string)=>v.toLowerCase().replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
export const date=(s:string|null)=>s?new Date(s).toLocaleDateString('en-KE',{timeZone:'Africa/Nairobi'}):'—';
export const dateTime=(s:string)=>new Date(s).toLocaleString('en-KE',{timeZone:'Africa/Nairobi',dateStyle:'medium',timeStyle:'short'});
export const money=(s:string)=>new Intl.NumberFormat('en-KE',{style:'currency',currency:'KES'}).format(Number(s));
