import {ReportPayload,Template} from './report-document';
import {exportCsv} from './export';
import {renderPdf} from './report-pdf';
import {renderXlsx} from './report-xlsx';
export type ReportFormat='PDF'|'XLSX'|'CSV';
export interface ReportMetadata{id:string;title:string;revision:number;digest:string;template:Template}
export function renderReport(p:ReportPayload,m:ReportMetadata,format:ReportFormat){
 const rows=m.template==='INDICATOR_BRIEF'?p.rows.slice(0,1):p.rows;
 if(format==='PDF')return renderPdf(p,m,rows);
 if(format==='XLSX')return renderXlsx(p,m,rows);
 return Buffer.from(exportCsv([['Environment','Report ID','Revision','Digest','Publication','Period','Metric','Metric version','Dimensions','Area code','Area','Unit','Value','Reporting','Expected','Coverage %'],...rows.map(r=>['SYNTHETIC ONLY',m.id,m.revision,m.digest,p.publicationVersion,p.periodCode,p.metric,p.metricVersion,p.dimensions,r.code,r.name,r.unit,Number(r.value),r.reporting,r.expected,Number(r.coverage)])]),'utf8');
}
