import type { Page } from '@playwright/test';

/** Opens a page from the menu. On phones some pages are behind the Menu button. */
export async function openPage(page: Page, name: string): Promise<void> {
  const link = page.locator('#nav').getByRole('link', { name, exact: true });
  const menu = page.getByRole('button', { name: 'Menu' });
  await page.locator('#nav a').first().waitFor();
  if (!(await link.isVisible())) await menu.click();
  await link.click();
}

/** Presses a button in the window that asks for confirmation. */
export const answer = (page: Page, label: string) =>
  page.locator('dialog.modal').getByRole('button', { name: label, exact: true }).click();

/** The newest short message. */
export const newestToast = (page: Page) => page.locator('.toast').last();
