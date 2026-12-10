import { expect, type Page } from '@playwright/test';

export async function enterResort(page: Page, name = 'Clover') {
  await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:45_000});
  if (await page.locator('#welcome').isVisible()) {
    await page.getByLabel('Name your capybara').fill(name);
    await page.getByRole('button',{name:'Enter the resort'}).click();
  }
  await expect(page.locator('#floor-menu')).toBeVisible();
}

export async function seedSave(page: Page, data: Record<string, unknown>) {
  const {channel} = await (await page.request.get('version.json')).json();
  const key = `capycasino:${channel}:run`;
  await page.addInitScript(({channel,key,data}) => {
    localStorage.setItem(`capycasino:${channel}:fallback`, '1');
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(data));
  },{channel,key,data});
  return key;
}
