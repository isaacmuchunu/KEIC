// Curriculum codes, not synthetic observations. Stage-based SNE is distinct from inclusive regular grades.
export const educationLevels=['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR','SNE'] as const;
export const sneStages=['SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL'] as const;
export const regularGrades=['PP1','PP2',...Array.from({length:12},(_,i)=>'G'+(i+1))];
export const gradeMatchesLevel=(level:string,code:string)=>level==='SNE'?sneStages.includes(code as typeof sneStages[number]):!code.startsWith('SNE_');
