import chroma from 'chroma-js'

export interface ChartPalette {
  id: string
  name: string
  colors: string[]
}

/**
 * Categorical palettes. Colors are assigned in this fixed order, so a series
 * keeps its color when others are hidden. "Classic" is the default: its order
 * keeps neighbouring series distinguishable for color-blind readers.
 */
export const CHART_PALETTES: ChartPalette[] = [
  { id: 'euclid', name: 'Classic', colors: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'] },
  { id: 'lagoon', name: 'Lagoon', colors: ['#0e9aa7', '#5ce1e6', '#1f6f8b', '#99e1d9', '#3da4ab', '#0b4f6c', '#7bdff2', '#147d8a'] },
  { id: 'sunset', name: 'Sunset', colors: ['#f25f5c', '#ffb347', '#ffd166', '#ef476f', '#f78c6b', '#c44569', '#ff9f80', '#a83279'] },
  { id: 'forest', name: 'Forest', colors: ['#2d6a4f', '#52b788', '#95d5b2', '#1b4332', '#74c69d', '#40916c', '#b7e4c7', '#081c15'] },
  { id: 'berry', name: 'Berry', colors: ['#7b2cbf', '#e0aaff', '#c77dff', '#5a189a', '#9d4edd', '#3c096c', '#f72585', '#b5179e'] },
  { id: 'pastel', name: 'Pastel', colors: ['#8ecae6', '#ffb4a2', '#b5e48c', '#ffd6a5', '#cdb4db', '#a0c4ff', '#fdffb6', '#ffc6ff'] },
  { id: 'vivid', name: 'Vivid', colors: ['#3a86ff', '#ff006e', '#fb5607', '#ffbe0b', '#8338ec', '#06d6a0', '#ef476f', '#118ab2'] },
  { id: 'corporate', name: 'Corporate', colors: ['#1d3557', '#457b9d', '#a8dadc', '#e63946', '#f1c453', '#2a9d8f', '#6d6875', '#264653'] },
  { id: 'earth', name: 'Earth', colors: ['#bc6c25', '#606c38', '#dda15e', '#283618', '#a98467', '#6c584c', '#adc178', '#7f5539'] },
  { id: 'neon', name: 'Neon', colors: ['#39ff14', '#ff3131', '#1f51ff', '#fff01f', '#bc13fe', '#00f5ff', '#ff6ec7', '#ff8b00'] },
  { id: 'mono-blue', name: 'Blues', colors: ['#104281', '#256abf', '#3987e5', '#6da7ec', '#9ec5f4', '#1c5cab', '#5598e7', '#cde2fb'] },
  { id: 'mono-gray', name: 'Grays', colors: ['#18181b', '#52525b', '#a1a1aa', '#3f3f46', '#71717a', '#d4d4d8', '#27272a', '#e4e4e7'] },
  { id: 'warm', name: 'Warm', colors: ['#d62828', '#f77f00', '#fcbf49', '#9e2a2b', '#e09f3e', '#540b0e', '#ff7b00', '#ffb703'] },
  { id: 'cool', name: 'Cool', colors: ['#4361ee', '#4cc9f0', '#3a0ca3', '#4895ef', '#7209b7', '#560bad', '#48bfe3', '#5390d9'] },
]

export const DEFAULT_PALETTE_ID = 'euclid'

export const getPalette = (id: string): ChartPalette =>
  CHART_PALETTES.find((p) => p.id === id) ?? CHART_PALETTES[0]

/**
 * Color for the i-th entity. Past the palette's length the hues repeat one
 * lightness step lighter per round, so no two entities share a color.
 */
export const paletteColor = (paletteId: string, index: number): string => {
  const { colors } = getPalette(paletteId)
  const base = colors[index % colors.length]
  const round = Math.floor(index / colors.length)
  if (round === 0) return base
  try {
    return chroma(base).brighten(round * 0.9).hex()
  } catch {
    return base
  }
}

/** Ink that stays readable on top of `fill`. */
export const contrastInk = (fill: string, dark = '#0b0b0b', light = '#ffffff'): string => {
  try {
    return chroma(fill).luminance() > 0.42 ? dark : light
  } catch {
    return dark
  }
}

export const withAlpha = (color: string, alpha: number): string => {
  try {
    return chroma(color).alpha(alpha).css()
  } catch {
    return color
  }
}

/** Light-to-dark scale of one hue, for magnitude (heatmaps). */
export const sequentialScale = (hue: string, background = '#ffffff') => {
  let low: string
  try {
    low = chroma.mix(background && chroma.valid(background) ? background : '#ffffff', hue, 0.08, 'lab').hex()
  } catch {
    low = '#f4f4f5'
  }
  const high = chroma.valid(hue) ? chroma(hue).darken(0.6).hex() : '#104281'
  const scale = chroma.scale([low, hue, high]).domain([0, 0.7, 1]).mode('lab')
  return (t: number) => scale(Math.max(0, Math.min(1, t))).hex()
}

/** Lighter / darker variant used for tracks and secondary marks. */
export const tint = (color: string, amount: number): string => {
  try {
    return amount >= 0 ? chroma(color).brighten(amount).hex() : chroma(color).darken(-amount).hex()
  } catch {
    return color
  }
}
