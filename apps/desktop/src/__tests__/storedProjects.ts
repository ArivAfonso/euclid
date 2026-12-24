import Dexie from 'dexie'
import { vi } from 'vitest'
import { loadProjects, readProjects, removeProjects, type NewProject } from '@/utils/projectStorage'

const DB_NAME = 'EuclidProjects'

/** The projects as the database holds them, newest first, read past utils/projectStorage */
export const readStoredProjects = async (): Promise<NewProject[]> => {
  const db = await new Dexie(DB_NAME).open()
  try {
    const pages = new Map((await db.table('pages').toArray()).map(({ id, json }) => [id, json]))
    return (await db.table('projects').toArray())
      .sort((a, b) => b.position - a.position)
      .map(({ position: _position, ...project }) => ({ ...project, canvasData: JSON.parse(pages.get(project.id)) }))
  } finally {
    db.close()
  }
}

export const clearStoredProjects = async () => {
  localStorage.clear()
  await loadProjects()
  await removeProjects(readProjects().map((project) => project.id))
}

/** Make the database refuse writes, as it does when the disk is full */
export const refuseProjectWrites = () => {
  const { put, add } = IDBObjectStore.prototype
  let attempts = 0
  const refusing = (original: typeof put) =>
    function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
      if (this.transaction.db.name !== DB_NAME) return original.apply(this, args)
      attempts++
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    }
  const spies = [
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(refusing(put)),
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(refusing(add)),
  ]
  return { attempts: () => attempts, restore: () => spies.forEach((spy) => spy.mockRestore()) }
}
