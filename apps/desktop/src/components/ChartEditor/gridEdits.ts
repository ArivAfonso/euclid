import type { ChartData, ChartSpec } from '@/utils/chart/types'
import { DEFAULT_SELECTION, type IndexMap, matrixToData, parseDelimited, remapSelection } from '@/utils/chart/data'

/** How a grid edit moved rows / columns, so the data selection can follow. */
export interface GridEditMaps {
  columns?: IndexMap
  rows?: IndexMap
  /** The grid was reshaped (transposed / replaced): start the selection over. */
  reset?: boolean
}

export const applyGridEdit = (spec: ChartSpec, data: ChartData, maps?: GridEditMaps): ChartSpec => ({
  ...spec,
  data,
  selection: maps?.reset
    ? { ...DEFAULT_SELECTION }
    : maps
      ? remapSelection(spec.selection, maps)
      : spec.selection,
})

/** Replace all data (import / paste / example) and start the selection over. */
export const replaceData = (spec: ChartSpec, data: ChartData): ChartSpec => applyGridEdit(spec, data, { reset: true })

export const DATA_FILE_ACCEPT = '.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain'

/** Read a CSV / TSV file into chart data. */
export const readDataFile = async (file: File, header: boolean | 'auto' = 'auto'): Promise<ChartData> => {
  const text = await file.text()
  const delimiter = /\.tsv$/i.test(file.name) ? '\t' : undefined
  return matrixToData(parseDelimited(text, delimiter), header)
}
