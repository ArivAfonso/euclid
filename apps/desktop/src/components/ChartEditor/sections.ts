/** Groups of chart settings: tabs in the editor, stacked cards in the side panel. */
export type SettingsSection = 'chart' | 'colors' | 'text' | 'axes'

export const SETTINGS_TABS: { id: SettingsSection; label: string }[] = [
  { id: 'chart', label: 'Chart' },
  { id: 'colors', label: 'Colors' },
  { id: 'text', label: 'Text' },
  { id: 'axes', label: 'Axes' },
]
