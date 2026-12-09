export const educationLevels=['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR','SNE'] as const;
export const levelLabels:Record<string,string>={PRE_PRIMARY:'Pre-Primary',PRIMARY:'Primary',JUNIOR:'Junior School',SENIOR:'Senior School',SNE:'Special Needs Education (stage-based)'};
export const sneStages=[{code:'SNE_FOUNDATION',name:'Foundation'},{code:'SNE_INTERMEDIATE',name:'Intermediate'},{code:'SNE_PREVOCATIONAL',name:'Prevocational'},{code:'SNE_VOCATIONAL',name:'Vocational'}];

export const gradesByLevel:Record<string,{code:string;name:string}[]>={PRE_PRIMARY:[{code:'PP1',name:'PP1'},{code:'PP2',name:'PP2'}],PRIMARY:Array.from({length:6},(_,i)=>({code:'G'+(i+1),name:'Grade '+(i+1)})),JUNIOR:Array.from({length:3},(_,i)=>({code:'G'+(i+7),name:'Grade '+(i+7)})),SENIOR:Array.from({length:3},(_,i)=>({code:'G'+(i+10),name:'Grade '+(i+10)})),SNE:sneStages};
export const gradeOptions=Object.values(gradesByLevel).flat();
