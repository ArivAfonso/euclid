import type { Component } from 'vue'
import { AppWindow, FileImage, Globe, Image as ImageIcon, PenTool, Printer } from '@lucide/vue'

export type ElementDownloadFormat = 'png' | 'jpeg' | 'webp' | 'tiff' | 'ico' | 'svg'

export interface ElementDownloadEntry {
  format: ElementDownloadFormat
  label: string
  /** For menus that take a component (bubble menu) */
  icon: Component
  /** For menus that look icons up by name (context menu's iconMap) */
  iconName: string
}

const FORMATS: ElementDownloadEntry[] = [
  { format: 'png', label: 'PNG', icon: FileImage, iconName: 'FileImage' },
  { format: 'jpeg', label: 'JPEG', icon: ImageIcon, iconName: 'ImageIcon' },
  { format: 'webp', label: 'WebP', icon: Globe, iconName: 'Globe' },
  { format: 'tiff', label: 'TIFF', icon: Printer, iconName: 'Printer' },
  { format: 'ico', label: 'ICO', icon: AppWindow, iconName: 'AppWindow' },
  { format: 'svg', label: 'SVG', icon: PenTool, iconName: 'PenTool' },
]

/** The formats a selected element can be downloaded as */
export const elementDownloadFormats = (): ElementDownloadEntry[] => FORMATS
