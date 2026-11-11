import { expect, test } from '@playwright/test'
import { buildProject, openSeededProject, waitForEditor } from './helpers'

const openSettings = async (page: import('@playwright/test').Page) => {
  // The gear button is the last button in the left rail
  await page.locator('[data-onboarding="left-sidebar"] button').last().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  return dialog
}

test.describe('settings & theme', () => {
  test('toggles dark mode from the editor settings modal', async ({ page }) => {
    await openSeededProject(page, buildProject())
    const dialog = await openSettings(page)

    await dialog.getByRole('radio', { name: 'Dark' }).click()

    await expect
      .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
      .toBe(true)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('theme'))).toBe('dark')
  })

  test('persists the theme across a reload', async ({ page }) => {
    await openSeededProject(page, buildProject())
    const dialog = await openSettings(page)

    await dialog.getByRole('radio', { name: 'Dark' }).click()
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()

    await page.reload()
    await waitForEditor(page)

    await expect
      .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
      .toBe(true)
  })

  test('exposes canvas preferences in the settings modal', async ({ page }) => {
    await openSeededProject(page, buildProject())
    const dialog = await openSettings(page)

    await dialog.getByRole('tab', { name: 'Canvas' }).click()

    await expect(dialog.getByText('Measurement unit')).toBeVisible()
    await expect(dialog.getByText('Show grid', { exact: true })).toBeVisible()

    await dialog.getByRole('tab', { name: 'Guides & Snapping' }).click()
    await expect(dialog.getByText('Snap to grid', { exact: true })).toBeVisible()
  })

  test('exposes the auto-save preference', async ({ page }) => {
    await openSeededProject(page, buildProject())
    const dialog = await openSettings(page)

    await expect(dialog.getByText('Auto save', { exact: true })).toBeVisible()
    // The theme is picked with cards, so Auto Save is the General section's only switch
    await expect(dialog.getByRole('switch')).toHaveCount(1)
  })

  test('exposes the bubble menu preference', async ({ page }) => {
    await openSeededProject(page, buildProject())
    const dialog = await openSettings(page)

    await dialog.getByRole('tab', { name: 'Overlays' }).click()
    const toggle = dialog.getByRole('switch', { name: 'Bubble menu' })
    await expect(toggle).toBeChecked()

    await toggle.click()
    await expect.poll(() => page.evaluate(() => localStorage.getItem('showBubbleMenu'))).toBe('false')
  })
})
