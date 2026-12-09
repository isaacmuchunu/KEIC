import {test,expect,type Page} from '@playwright/test';
const areas={kenya:{id:'kenya',code:'DEMO-KE',name:'Kenya',tier:'NATIONAL'},kiambu:{id:'kiambu',code:'DEMO-22',name:'Kiambu',tier:'COUNTY'},nairobi:{id:'nairobi',code:'DEMO-47',name:'Nairobi',tier:'COUNTY'},kikuyu:{id:'kikuyu',code:'DEMO-KIKUYU',name:'Kikuyu',tier:'SUBCOUNTY'},school:{id:'school',code:'DEMO-SCHOOL',name:'Demonstration school',tier:'INSTITUTION'}};
const stat=(v:number)=>({value:String(v),unit:'learners',status:'AVAILABLE',reason:null,reportingInstitutions:1,expectedInstitutions:1,coveragePercent:'100',numerator:String(v),denominator:null,missingMeasureRows:0});
const feature=(a:any,n:number)=>({type:'Feature',id:a.id,properties:{id:a.id,name:a.name,geometryStatus:'PROXY',proxy:true,value:'100',status:'AVAILABLE'},geometry:{type:'Polygon',coordinates:[[[36+n*.1,-.1],[36+n*.1+.08,-.1],[36+n*.1+.08,0],[36+n*.1,-.1]]]}});
function report(root:string,v:number){
 const a=areas[root as keyof typeof areas],child=root==='kenya'?[areas.kiambu,areas.nairobi]:root==='kiambu'?[areas.kikuyu]:[areas.school];
 const groupBy=child[0].tier;const fs=child.filter(c=>c.tier!=='INSTITUTION').map(feature);
 return {kind:'GEOGRAPHIC',root:a,groupBy,total:stat(v),items:child.map(c=>({...c,statistics:stat(v),geometryStatus:c.tier==='INSTITUTION'?'NOT_APPLICABLE':'PROXY',proxy:true,drillable:c.tier!=='INSTITUTION'})),geometry:{type:'FeatureCollection',features:fs},rootGeometry:root==='kenya'?null:feature(a,0),geometryCoverage:{expected:fs.length,available:fs.length,missingOrInvalid:0},legend:{breaks:['100','200'],unit:'learners',missingCount:0,partialCount:0},unmappedInstitutionCount:0,disclaimer:'Test-only geometry',synthetic:true};
}
async function mock(page:Page,role:string){
 const calls:string[]=[];
 await page.route('**/api/v1/workspace/**/report?*',async route=>{
  const url=new URL(route.request().url()),root=url.searchParams.get('rootId')!;calls.push(root);
  const allowed=role==='national'?['kenya','kiambu','nairobi','kikuyu']:role==='county'||role==='tsc'?['kiambu','kikuyu']:['kikuyu'];
  if(!allowed.includes(root)){await route.fulfill({status:404,json:{}});return}
  await route.fulfill({json:report(root,root==='kenya'?1000:root==='kiambu'?200:100)});
 });
 return calls;
}
test('national can drill county then subcounty and return to national',async({page})=>{
 const calls=await mock(page,'national');await page.goto('/test/browser/fixture.html?role=national');
 await expect(page.getByRole('heading',{name:'National intelligence overview'})).toBeVisible();
 await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kenya');await expect(page.getByTestId('scope-map')).toHaveAttribute('data-feature-count','2');
 await page.getByRole('button',{name:'Explore Kiambu',exact:true}).click();
 await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');await expect(page.getByRole('button',{name:'Explore Nairobi',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Explore Kikuyu',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kikuyu');await expect(page.getByTestId('scope-map')).toHaveAttribute('data-feature-count','0');
 await expect(page.getByText('Demonstration school',{exact:true})).toBeVisible();await page.getByRole('button',{name:'National overview',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kenya');expect(calls).toContain('kenya');
});
test('county starts at county and never requests national or another county',async({page})=>{
 const calls=await mock(page,'county');await page.goto('/test/browser/fixture.html?role=county');
 await expect(page.getByRole('heading',{name:'County intelligence overview'})).toBeVisible();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');await expect(page.getByRole('button',{name:'National overview',exact:true})).toHaveCount(0);await expect(page.getByText('Nairobi',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Explore Kikuyu',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kikuyu');await page.getByRole('button',{name:'County overview',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');expect(calls.every(c=>['kiambu','kikuyu'].includes(c))).toBeTruthy();
});
test('subcounty starts at assigned subcounty, no parent breadcrumb or sibling data',async({page})=>{
 const calls=await mock(page,'subcounty');await page.goto('/test/browser/fixture.html?role=subcounty');
 await expect(page.getByRole('heading',{name:'Sub-county intelligence overview'})).toBeVisible();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kikuyu');await expect(page.getByText('Kiambu',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Explore Kiambu',exact:true})).toHaveCount(0);expect(calls.every(c=>c==='kikuyu')).toBeTruthy();
});
test('TSC receives only workforce navigation and required staffing dimensions',async({page})=>{
 const calls=await mock(page,'tsc');await page.goto('/test/browser/fixture.html?role=tsc');
 await expect(page.getByRole('button',{name:'Learners',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Workforce',exact:true})).toBeVisible();
 await page.getByLabel('StaffCategory *',{exact:true}).fill('ALL');
 await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');expect(calls.every(c=>c==='kiambu')).toBeTruthy();
});
test('changing filters removes previous report before slower response arrives',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const url=new URL(route.request().url()),v=url.searchParams.get('publicationVersion');if(v==='2')await new Promise(r=>setTimeout(r,800));await route.fulfill({json:report('kiambu',v==='2'?777:200)})});
 await page.goto('/test/browser/fixture.html?role=county');await expect(page.getByTestId('scope-map')).toBeVisible();
 await page.getByLabel('Publication',{exact:true}).selectOption('2');await expect(page.getByTestId('scope-map')).toHaveCount(0);await expect(page.getByRole('status')).toContainText('Loading authorised intelligence');await expect(page.getByTestId('scope-map')).toBeVisible();await expect(page.locator('.kpi').first()).toContainText('777');
});

test('reselecting current overview preserves the current report',async({page})=>{await mock(page,'county');await page.goto('/test/browser/fixture.html?role=county');await expect(page.getByTestId('scope-map')).toBeVisible();await page.getByRole('button',{name:'County overview',exact:true}).click();await expect(page.getByTestId('scope-map')).toBeVisible();await page.getByRole('button',{name:'Learners',exact:true}).click();await expect(page.getByTestId('scope-map')).toBeVisible();});
