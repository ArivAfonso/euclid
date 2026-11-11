import type { DateFieldFormat, FieldType } from './richTextTypes'

/** What fields need to know about where the text box is */
export interface FieldContext {
  /** 1-based page the text box is on */
  pageNumber: number
  pageCount: number
  /** Project name */
  title: string
  now?: Date
}

export const FIELD_LABELS: Record<FieldType, string> = {
  page: 'Page number',
  pages: 'Page count',
  date: 'Date',
  time: 'Time',
  title: 'Project name',
}

export function formatFieldValue(type: FieldType, context: FieldContext, format?: DateFieldFormat): string {
  const now = context.now ?? new Date()
  switch (type) {
    case 'page': return String(context.pageNumber)
    case 'pages': return String(context.pageCount)
    case 'title': return context.title || 'Untitled'
    case 'time': return new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(now)
    case 'date':
      if (format === 'iso') {
        const pad = (n: number) => String(n).padStart(2, '0')
        return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
      }
      return new Intl.DateTimeFormat(undefined, { dateStyle: format === 'short' ? 'short' : 'long' }).format(now)
  }
}

// The editor registers where fields get their context; renderers pass their own
let contextProvider: (() => FieldContext) | null = null

export const setFieldContextProvider = (provider: (() => FieldContext) | null) => {
  contextProvider = provider
}

export const getFieldContext = (): FieldContext | null => contextProvider?.() ?? null
