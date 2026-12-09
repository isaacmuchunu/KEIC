// CSV text columns are explicitly prefixed as text to prevent spreadsheet interpretation.
// Numeric data is exported only from server-validated aggregate results.
export function exportCsv(rows:readonly (readonly (string|number|null)[])[]){
 const cell=(v:string|number|null)=>{const text=v===null?'':typeof v==='string'?"'"+v:String(v);return '"'+text.replaceAll('"','""')+'"';};
 return rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
