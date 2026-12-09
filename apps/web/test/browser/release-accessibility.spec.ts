import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('mobile navigation is absent from focus order when closed; modal traps focus and restores opener',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.goto('/test/browser/fixture.html?role=county');
 const opener=page.getByRole('button',{name:'Open navigation'});
 await expect(page.getByRole('button',{name:'Operations centre',exact:true})).toHaveCount(0);
 await opener.focus();await page.keyboard.press('Enter');
 const dialog=page.getByRole('dialog',{name:'Workspace navigation'});
 await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Close navigation'})).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect.poll(()=>dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
 await page.keyboard.press('Tab');await expect(dialog.getByRole('button',{name:'Close navigation'})).toBeFocused();
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(opener).toBeFocused();
 await expect(opener).toHaveAttribute('aria-expanded','false');
});
test('desktop skip link reaches main landmark and current overview is identified',async({page})=>{
 await page.goto('/test/browser/fixture.html?role=county');
 await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to dashboard'})).toBeFocused();
 await page.keyboard.press('Enter');await expect(page.getByRole('main')).toBeFocused();
 await expect(page.locator('aside [aria-current="page"]')).toHaveCount(1);
});
