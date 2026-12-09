export interface DataQuery{rootId:string;periodId:string;domain:string;purpose:string}
export interface Source{id:string;code:string;name:string;enabled:boolean;canSubmit?:boolean;intakeChannel?:string;identifierScheme?:string|null;refreshHours:number|null;contracts:{id:string;version:number;kinds:string[];schoolMaster?:boolean}[]}
export interface BatchRow{id:string;state:string;createdAt:string;source:{code:string;name:string};rows:number;submittedByMe:boolean}
export interface DataRegister{sources:Source[];institutions:{id:string;name:string;code:string}[];items:BatchRow[];canCreate:boolean;truncated:boolean;synthetic:boolean}
export interface BatchDetail{id:string;state:string;source:BatchRow['source'];createdAt:string;rowCount:number;upload?:{sha256:string;format:string;template:string;parserVersion:string}|null;issues:{id:string;rawRecordId:string;reasonCode:string;severity:string;state:string}[];facts:{id:string;institutionId:string;periodId:string;dimensionKey:string;revision:number}[];actions:BatchAction[];canRequestCorrection:boolean;correction:{id:string;state:string}|null;truncated:boolean;synthetic:boolean}
export type BatchAction='validate'|'approve'|'reject'|'publish';
export interface BatchInput{sourceId:string;contractId:string;idempotencyKey:string;csv:string}
export interface CorrectionInput{replacementBatchId:string;factId?:string;issueId?:string;reason:string}
export interface BatchResult{id:string;state:string;version?:number;replayed?:boolean}

export interface SpreadsheetInput{sourceId:string;contractId:string;idempotencyKey:string;fileFormat:'CSV'|'XLSX';template:string;contentBase64:string}

export interface SchoolMasterPreview{items:{row:number;externalCode:string;submittedName:string;submittedSubCounty:string;submittedLevels:string[];status:string;differences:string[];matchedSchool?:{code:string;name:string;levels:string[]}}[];sha256:string;synthetic:boolean;registryChanged:boolean}
