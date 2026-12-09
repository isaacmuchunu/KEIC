// Test-only synthetic annual matched-term values.
const years=Array.from({length:12},(_,i)=>2015+i);
exports.years=years;
exports.linear=years.map((year,i)=>({year,value:100+10*i}));
exports.constant=years.map(year=>({year,value:100}));
exports.regimeShift=years.map((year,i)=>({year,value:100+10*Math.min(i,7)}));
exports.cases=[
 {domain:'LEARNERS',measure:'ENROLMENT',metric:'reported_enrolment',kind:'ENROLMENT',dimensions:{gradeCode:'G2',sexCode:'F'},expected:220,payload:i=>({level:'PRIMARY',gradeCode:'G2',sexCode:'F',count:100+10*i})},
 {domain:'WORKFORCE',measure:'STAFF_REQUIREMENT',metric:'teacher_coverage',kind:'WORKFORCE',dimensions:{staffCategory:'ALL',measureUnit:'HEADCOUNT'},expected:44,payload:i=>({staffCategory:'ALL',measureUnit:'HEADCOUNT',deployed:10,required:20+2*i})},
 {domain:'INFRASTRUCTURE',measure:'FACILITY_OCCUPANCY',metric:'capacity_utilisation',kind:'FACILITY',dimensions:{category:'CLASSROOM'},expected:210,payload:i=>({category:'CLASSROOM',total:5,usable:5,capacity:250,occupancy:150+5*i})}
];
