import { expect, test, type Page } from '@playwright/test'
import {
  LEGACY_PROJECTS_KEY,
  buildProject,
  createProjectViaUI,
  goToProjects,
  readStoredProjects,
  seedAppState,
  waitForEditor,
} from './helpers'

const notification = (page: Page, text: string) =>
  page.getByRole('region', { name: /Notifications/ }).getByRole('listitem').filter({ hasText: text })

/** Lets a test make the project database refuse writes, as a full disk does */
const addDiskFullSwitch = (page: Page) =>
  page.addInitScript(() => {
    for (const method of ['add', 'put'] as const) {
      const original = IDBObjectStore.prototype[method]
      IDBObjectStore.prototype[method] = function (this: IDBObjectStore, ...args: any[]) {
        if ((window as any).diskFull && this.transaction.db.name === 'EuclidProjects') {
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
        }
        return (original as any).apply(this, args)
      }
    }
  })

const setDiskFull = (page: Page, full: boolean) =>
  page.evaluate((value) => {
    (window as any).diskFull = value
  }, full)

const templateFile = (name: string, photoSize = 0) => {
  const [template] = buildProject().canvasData as any[]
  // Extra text on the workspace stands in for an embedded photo
  const objects = [{ ...template.objects[0], photo: `“${'x'.repeat(photoSize)}”` }]
  return { name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...template, name, objects })) }
}

const openImport = async (page: Page, files: ReturnType<typeof templateFile>[]) => {
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type="file"]').setInputFiles(files)
  return dialog
}

test.describe('project storage', () => {
  test('moves projects from localStorage once, and keeps them across a restart', async ({ page }) => {
    await seedAppState(page)
    await goToProjects(page)
    await page.evaluate(([key, json]) => localStorage.setItem(key, json), [
      LEGACY_PROJECTS_KEY,
      JSON.stringify([buildProject({ id: 'new', name: 'Newer' }), buildProject({ id: 'old', name: 'Older' })]),
    ] as const)

    await page.reload()
    await expect(page.locator('.project-card-name')).toHaveText(['Newer', 'Older'])
    expect(await page.evaluate((key) => localStorage.getItem(key), LEGACY_PROJECTS_KEY)).toBeNull()

    await page.reload()
    await expect(page.locator('.project-card-name')).toHaveText(['Newer', 'Older'])
    await page.locator('.project-card-name', { hasText: 'Older' }).click()
    await waitForEditor(page)
  })

  test('holds several times what localStorage could', async ({ page }) => {
    await seedAppState(page)
    await goToProjects(page)
    const dialog = await openImport(page, ['One', 'Two', 'Three'].map((name) => templateFile(name, 6_000_000)))
    await dialog.getByRole('button', { name: 'Import 3 Projects' }).click()
    await expect(notification(page, '3 projects created')).toBeVisible()

    await page.reload()
    await expect(page.locator('.project-card-name')).toHaveText(['One', 'Two', 'Three'])
    await page.locator('.project-card-name', { hasText: 'Three' }).click()
    await waitForEditor(page)
  })

  test('says when an import could not be stored, and lets it be tried again', async ({ page }) => {
    await seedAppState(page)
    await addDiskFullSwitch(page)
    await goToProjects(page)
    const dialog = await openImport(page, [templateFile('Poster')])

    await setDiskFull(page, true)
    await dialog.getByRole('button', { name: 'Import 1 Project' }).click()
    await expect(dialog.getByRole('alert')).toContainText('none were imported')
    await expect(dialog).toContainText('Poster')
    expect(await readStoredProjects(page)).toHaveLength(0)

    await setDiskFull(page, false)
    await dialog.getByRole('button', { name: 'Import 1 Project' }).click()
    await expect(page.locator('.project-card-name')).toHaveText('Poster')
    expect(await readStoredProjects(page)).toHaveLength(1)
  })

  test('says when a new project could not be stored, and Save stores it later', async ({ page }) => {
    await seedAppState(page)
    await addDiskFullSwitch(page)
    await goToProjects(page)
    await setDiskFull(page, true)

    await page.locator('[data-onboarding="new-project-btn"]:visible').first().click()
    await page.getByRole('dialog').getByPlaceholder('My Project').fill('Rescued')
    await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
    await waitForEditor(page)
    await expect(notification(page, 'This project is not saved')).toBeVisible()
    expect(await readStoredProjects(page)).toHaveLength(0)

    // Leaving would lose it, so the first try stays
    await page.locator('[data-onboarding="left-sidebar"] button').first().click()
    await expect(notification(page, 'Your changes are not saved')).toBeVisible()
    await expect(page).toHaveURL(/\/editor/)

    await setDiskFull(page, false)
    expect(await page.evaluate(() => (window as any).__euclidSave())).toBe(true)
    await expect(page).toHaveURL(/[?&]project=/)
    expect((await readStoredProjects(page)).map((project) => project.name)).toEqual(['Rescued'])

    await page.locator('[data-onboarding="left-sidebar"] button').first().click()
    await expect(page.locator('.project-card-name')).toHaveText('Rescued')
  })

  test('shows a failed save in the editor and recovers from it', async ({ page }) => {
    await addDiskFullSwitch(page)
    await createProjectViaUI(page, 'Full Disk')
    await setDiskFull(page, true)
    expect(await page.evaluate(() => (window as any).__euclidSave())).toBe(false)
    const bar = page.locator('[data-onboarding="bottom-bar"]')
    await expect(bar).toContainText('Couldn’t save')

    await setDiskFull(page, false)
    expect(await page.evaluate(() => (window as any).__euclidSave())).toBe(true)
    await expect(bar).toContainText('Saved')
  })
})

const openUploads = async (page: Page) => {
  await page.locator('#left-tabs-uploads').click()
  await expect(page.getByRole('heading', { name: 'Uploads' })).toBeVisible()
}

/** An SVG of about `size` characters once it is a data URL */
const photo = (name: string, size: number) => ({
  name: `${name}.svg`,
  mimeType: 'image/svg+xml',
  buffer: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><!--${name}${'x'.repeat(size)}--><rect width="40" height="40"/></svg>`),
})

test.describe('upload storage', () => {
  const thumbnails = (page: Page) => page.getByRole('button', { name: 'Add to the page' })

  test('keeps more than localStorage could across a restart', async ({ page }) => {
    await createProjectViaUI(page, 'Photos')
    await openUploads(page)
    for (const [index, name] of ['one', 'two', 'three'].entries()) {
      const chooser = page.waitForEvent('filechooser')
      await page.getByRole('button', { name: 'Upload image' }).first().click()
      await (await chooser).setFiles(photo(name, 3_000_000))
      await expect(thumbnails(page)).toHaveCount(index + 1)
    }

    await page.reload()
    await waitForEditor(page)
    await openUploads(page)
    await expect(thumbnails(page)).toHaveCount(3)
    expect(await page.evaluate(() => localStorage.getItem('uploaded_images'))).toBeNull()
  })

  test('moves the uploads saved in localStorage', async ({ page }) => {
    await createProjectViaUI(page, 'Old Uploads')
    const image = `data:image/svg+xml;base64,${photo('old', 0).buffer.toString('base64')}`
    await page.evaluate((value) => localStorage.setItem('uploaded_images', JSON.stringify([value])), image)

    await page.reload()
    await waitForEditor(page)
    expect(await page.evaluate(() => localStorage.getItem('uploaded_images'))).toBeNull()
    await openUploads(page)
    await expect(thumbnails(page)).toHaveCount(1)

    await thumbnails(page).hover()
    await page.getByRole('button', { name: 'Remove from uploads' }).click()
    await expect(thumbnails(page)).toHaveCount(0)
  })
})
