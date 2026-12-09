// Test fixtures, not operational records.
exports.staffBaseline={rootId:'demo-sub',periodId:'demo-period',publicationVersion:1,domain:'WORKFORCE',metric:'teacher_coverage',dimensions:'{"measureUnit":"HEADCOUNT","staffCategory":"ALL"}',mode:'STAFFING',unit:'headcount',schools:[{id:'a',code:'DEMO-A',name:'Synthetic donor',demand:20,resource:30},{id:'b',code:'DEMO-B',name:'Synthetic recipient',demand:15,resource:5}],lineageDigest:'a'.repeat(64),policyVersion:'E13-SCENARIO-v1'};
exports.assumptions=(a='a',b='b')=>({budgetKes:1000,maxAddedUnits:2,growthStressBps:1000,costStressBps:2000,alternatives:[{name:'Protected redistribution',growthBps:0,unitCostKes:0,transferCostKes:100,additions:[],transfers:[{fromId:a,toId:b,units:5}]},{name:'Excessive redistribution',growthBps:0,unitCostKes:0,transferCostKes:100,additions:[],transfers:[{fromId:a,toId:b,units:12}]}]});
exports.cases=[
 {domain:'LEARNERS',mode:'ENROLMENT',metric:'reported_enrolment',kind:'ENROLMENT',dimensions:{gradeCode:'G2',sexCode:'F'},payload:i=>({level:'PRIMARY',gradeCode:'G2',sexCode:'F',count:i?150:100})},
 {domain:'WORKFORCE',mode:'STAFFING',metric:'teacher_coverage',kind:'WORKFORCE',dimensions:{staffCategory:'ALL',measureUnit:'HEADCOUNT'},payload:i=>({staffCategory:'ALL',measureUnit:'HEADCOUNT',deployed:i?5:30,required:i?15:20})},
 {domain:'INFRASTRUCTURE',mode:'FACILITIES',metric:'capacity_utilisation',kind:'FACILITY',dimensions:{category:'CLASSROOM'},payload:i=>({category:'CLASSROOM',total:5,usable:5,capacity:i?100:150,occupancy:i?120:100})}
];
