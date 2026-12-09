import {test,expect} from '@playwright/test';
import {comparisonFixture} from '../../src/lib/synthetic/visualisations';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('mobile keyboard comparison works without geometry and never plots suppressed value',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const q=new URL(route.request().url()).searchParams,root=q.get('rootId')!;await route.fulfill({json:root==='kenya'&&q.get('geometryMode')==='NONE'?comparisonFixture():fixtureReport(root,fixtureValues[root])})});
 await page.goto('/test/browser/fixture.html?role=national');await page.getByLabel('Display mode').selectOption('NONE');
 const button=page.getByRole('button',{name:'Compare area values'});await expect(button).toBeVisible();await button.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('img',{name:'Authorised geographic indicator comparison; available measurements only'})).toBeVisible();await expect(page.getByTestId('scope-map')).toHaveCount(0);
 const comparison=page.locator('section').filter({has:page.getByRole('heading',{name:'Area comparison and reporting coverage'})});await expect(comparison.getByRole('row').filter({hasText:'Nairobi'})).toContainText('suppressed');await expect(comparison.getByRole('row').filter({hasText:'Nairobi'})).toContainText('—');
 await page.getByLabel('Comparison measure').selectOption('COVERAGE');await expect(page.getByRole('img',{name:'Authorised geographic reporting coverage; observed percentages only'})).toBeVisible();
 await page.getByLabel('Comparison measure').selectOption('VALUE');
 await test.info().attach('mobile-area-comparison',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
 await page.getByRole('button',{name:'Explore Kiambu',exact:true}).click();await expect(page.getByRole('heading',{name:'County intelligence overview'})).toBeVisible();await expect(page.getByRole('img',{name:'Authorised geographic indicator comparison; available measurements only'})).toHaveCount(0);
});
