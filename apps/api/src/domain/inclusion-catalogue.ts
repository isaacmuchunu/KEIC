// Internal planning categories; not disability diagnoses or statutory accessibility certifications.
export const inclusionCategories={"INCLUSION_ACCESS":["ENTRANCE","ROUTE","CLASSROOM","SANITATION","EMERGENCY_EGRESS"],"INCLUSION_DEVICE":["MOBILITY","VISION","HEARING","COMMUNICATION","ADAPTIVE_LEARNING"],"INCLUSION_STAFF":["SPECIALIST_TEACHER","LEARNER_SUPPORT","COMMUNICATION_SUPPORT"]} as const;
export const inclusionKinds=['INCLUSION','INCLUSION_ACCESS','INCLUSION_DEVICE','INCLUSION_STAFF'] as const;
export const inclusionDomain={INCLUSION:'LEARNERS',INCLUSION_ACCESS:'INFRASTRUCTURE',INCLUSION_DEVICE:'ICT',INCLUSION_STAFF:'WORKFORCE'} as const;
export type InclusionKind=typeof inclusionKinds[number];
