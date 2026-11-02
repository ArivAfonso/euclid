import { getGoogleFont, GOOGLE_FONT_OPTIONS, POPULAR_FONTS } from '@/configs/fonts'

export type FontSource = 'all' | 'google' | 'custom'

export interface FontFilters {
  search: string
  category: string
  source: FontSource
  favoritesOnly: boolean
  subset: string
  minVariants: number
}

export type FontRow =
  | { kind: 'heading'; key: string; label: string }
  | { kind: 'font'; key: string; family: string }

export interface FontLibraryInput {
  projectFonts: string[]
  customFonts: string[]
  favorites: Set<string>
  filters: FontFilters
}

export const DEFAULT_FONT_FILTERS: FontFilters = {
  search: '',
  category: 'all',
  source: 'all',
  favoritesOnly: false,
  subset: 'all',
  minVariants: 1,
}

const ALL_GOOGLE_FAMILIES = GOOGLE_FONT_OPTIONS.map((option) => option.value)

// Flat row list for the font picker's virtual list
export const buildFontRows = ({ projectFonts, customFonts, favorites, filters }: FontLibraryInput): FontRow[] => {
  const custom = new Set(customFonts)
  const term = filters.search.trim().toLowerCase()

  const matches = (family: string) => {
    if (term && !family.toLowerCase().includes(term)) return false
    if (filters.favoritesOnly && !favorites.has(family)) return false
    if (filters.source === 'custom' && !custom.has(family)) return false

    const font = getGoogleFont(family)
    if (filters.source === 'google' && (!font || custom.has(family))) return false
    // Category, subset and variant data only exists for Google fonts
    if (!font) return true
    if (filters.category !== 'all' && font.category !== filters.category) return false
    if (filters.subset !== 'all' && !font.subsets.includes(filters.subset)) return false
    return font.variants.length >= filters.minVariants
  }

  // Exact prefixes first, so "inter" lands on Inter rather than wherever it sorts
  const rank = (families: string[]) => {
    if (!term) return families
    const isPrefix = (family: string) => family.toLowerCase().startsWith(term)
    return [...families.filter(isPrefix), ...families.filter((family) => !isPrefix(family))]
  }

  // Narrowed views read as one list of results, so a font only appears once.
  // While browsing, All Fonts stays complete so it can be scanned alphabetically.
  const narrowed = Boolean(term) || filters.favoritesOnly
  const seen = new Set<string>()
  const rows: FontRow[] = []

  const addSection = (label: string, families: string[]) => {
    const visible = rank(families.filter(matches)).filter((family) => !narrowed || !seen.has(family))
    if (!visible.length) return
    rows.push({ kind: 'heading', key: `heading:${label}`, label })
    visible.forEach((family) => {
      seen.add(family)
      rows.push({ kind: 'font', key: `${label}:${family}`, family })
    })
  }

  addSection('Project Fonts', projectFonts)
  addSection('Custom Fonts', customFonts)
  if (!narrowed) addSection('Popular', POPULAR_FONTS)
  addSection('All Fonts', ALL_GOOGLE_FAMILIES)

  return rows
}
