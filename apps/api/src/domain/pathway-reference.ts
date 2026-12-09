import type {Prisma} from '@prisma/client';
export const pathwayCodes=['STEM','SOCIAL_SCIENCES','ARTS_SPORTS'] as const;
export async function pathwayReferenceValid(tx:Prisma.TransactionClient,curriculumId:string,p:Record<string,unknown>){
 if(typeof p.combinationCode!=='string'||typeof p.pathwayCode!=='string'||!pathwayCodes.some(c=>c===p.pathwayCode))return false;
 const combo=await tx.seniorCombinationReference.findUnique({where:{curriculumId_code:{curriculumId,code:p.combinationCode}}});
 if(!combo||combo.pathwayCode!==p.pathwayCode||combo.subjectCodes.length!==3||new Set(combo.subjectCodes).size!==3)return false;
 return await tx.learningAreaReference.count({where:{curriculumId,code:{in:combo.subjectCodes}}})===3;
}
