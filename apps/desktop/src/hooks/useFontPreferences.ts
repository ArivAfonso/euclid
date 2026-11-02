import { ref } from 'vue'

const FAVORITES_KEY = 'euclid-favorite-fonts'
const MAX_RECENT_FONTS = 10

const readList = (key: string): string[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const writeList = (key: string, value: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn(`Failed to save ${key}`, error)
  }
}

const recentKey = (templateId?: string) => `euclid-recent-fonts-${templateId || 'default'}`

// Shared so every open font picker agrees on the hearts
const favorites = ref(new Set(readList(FAVORITES_KEY)))

export default () => {
  const toggleFavorite = (family: string) => {
    const next = new Set(favorites.value)
    if (!next.delete(family)) next.add(family)
    favorites.value = next
    writeList(FAVORITES_KEY, Array.from(next))
  }

  const getRecentFonts = (templateId?: string) => readList(recentKey(templateId))

  const addRecentFont = (templateId: string | undefined, family: string) => {
    const recent = getRecentFonts(templateId).filter((item) => item !== family)
    writeList(recentKey(templateId), [family, ...recent].slice(0, MAX_RECENT_FONTS))
  }

  return { favorites, toggleFavorite, getRecentFonts, addRecentFont }
}
