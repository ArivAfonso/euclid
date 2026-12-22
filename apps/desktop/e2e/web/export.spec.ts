import fs from 'node:fs'
import { expect, test } from '@playwright/test'
import { buildProject, openSeededProject } from './helpers'

test.describe('export', () => {
  test('exports the document as JSON with the expected filename', async ({ page }) => {
    await openSeededProject(page, buildProject())

    await page.getByRole('button', { name: 'Download', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Download' })
    await dialog.getByRole('tablist', { name: 'Export format' }).getByRole('tab', { name: 'JSON' }).click()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Export JSON' }).click(),
    ])

    // Files are named after the project (useDownload.ts → baseName)
    expect(download.suggestedFilename()).toBe('E2E Project.json')

    const filePath = await download.path()
    const raw = fs.readFileSync(filePath!, 'utf8')
    const parsed = JSON.parse(raw)
    expect(parsed).toBeTruthy()
  })

  test('exports the current page as a PNG image', async ({ page }) => {
    await openSeededProject(page, buildProject())

    await page.getByRole('button', { name: 'Download', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Download' })
    // Image is the default tab and PNG the default file type
    await expect(dialog.getByRole('tab', { name: 'Image' })).toHaveAttribute('aria-selected', 'true')
    await expect(dialog.getByRole('combobox', { name: 'File type' })).toContainText('PNG')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Export PNG' }).click(),
    ])

    expect(download.suggestedFilename()).toBe('E2E Project.png')

    const filePath = await download.path()
    expect(fs.statSync(filePath!).size).toBeGreaterThan(0)
  })
})
