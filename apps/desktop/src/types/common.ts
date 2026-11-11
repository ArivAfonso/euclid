export type ExportTypes = 'image' | 'pdf' | 'json' | 'svg' | 'pptx' | ''
export type PoolType = 'editor' | 'template' | 'material' | 'text' | 'image' | 'illustration' | 'layer' | 'code' | 'pages' | 'uploads' | 'admin' | 'table'
export type SystemFont = {
  label: string
  value: string
}

export interface PathPoint {
  X: number
  Y: number
}

/**
 * One extra paint layer in an object's `effects` (see extension/effects/paintLayers):
 * type 0 a stroke layer, 1 a drop shadow, 2 a fill layer.
 */
export interface EffectItem {
  id: string
  type: number
  isFill: boolean
  isStroke: boolean
  isSkew: boolean
  visible?: boolean
  stroke: string
  strokeWidth: number
  strokeLineJoin: "bevel" | "miter" | "round"
  // Shadow properties
  offsetX?: number
  offsetY?: number
  blur?: number
  shadowColor?: string
  // Fill layer color
  fill?: string
}