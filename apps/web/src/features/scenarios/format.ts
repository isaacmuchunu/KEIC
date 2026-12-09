export const number=(v:number|null)=>v===null?'—':Intl.NumberFormat('en-KE',{maximumFractionDigits:0}).format(v);
export const kes=(v:string|number)=>'KES '+Intl.NumberFormat('en-KE',{maximumFractionDigits:0}).format(Number(v));
export const percent=(bps:number)=>Intl.NumberFormat('en-KE',{maximumFractionDigits:2,signDisplay:'exceptZero'}).format(bps/100)+'%';
