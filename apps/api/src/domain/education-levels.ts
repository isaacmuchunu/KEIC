// Canonical basic education taxonomy, not synthetic data.
export const educationLevels=['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR','SNE'] as const;
export type EducationLevel=typeof educationLevels[number];
export const sneStages=['SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL'] as const;
export const gradesByLevel:Readonly<Record<EducationLevel,readonly string[]>>=Object.freeze({
 PRE_PRIMARY:Object.freeze(['PP1','PP2']),
 PRIMARY:Object.freeze(['G1','G2','G3','G4','G5','G6']),
 JUNIOR:Object.freeze(['G7','G8','G9']),
 SENIOR:Object.freeze(['G10','G11','G12']),
 SNE:sneStages
});
export const regularGrades=educationLevels.filter(l=>l!=='SNE').flatMap(l=>gradesByLevel[l]);
export const gradeMatchesLevel=(level:string,code:string)=>Object.hasOwn(gradesByLevel,level)&&gradesByLevel[level as EducationLevel].includes(code);
