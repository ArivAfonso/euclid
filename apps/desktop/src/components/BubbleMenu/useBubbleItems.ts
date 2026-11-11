import { computed, type Ref, type ShallowRef } from 'vue'
import { debounce } from 'lodash-es'
import type { FabricObject } from 'fabric'
import {
  AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignJustify, AlignLeft,
  AlignRight, AlignStartHorizontal, AlignStartVertical, ArrowDown, ArrowUp, Baseline, BetweenHorizontalEnd,
  BetweenVerticalEnd, Bold, BringToFront, ChartColumn, Copy, CopyPlus, Crop, Download, Ellipsis, FlipHorizontal2,
  FlipVertical2, Group, ImageUp, Italic, Lock, MoveRight, PaintBucket, Paintbrush, Pause, PenLine, Play, RotateCcw,
  SendToBack, Sigma, Spline, Square, SquareDashed, TableCellsMerge, Trash2, Underline, Ungroup, Unlock,
} from 'lucide-vue-next'
import { AlignCommand, ElementNames, LayerCommand } from '@/types/elements'
import { useMainStore, useTemplatesStore } from '@/store'
import useHandleElement from '@/hooks/useHandleElement'
import useHandleTool from '@/hooks/useHandleTool'
import useRichText from '@/hooks/useRichText'
import useMathEditor from '@/hooks/useMathEditor'
import useChartEditor from '@/hooks/useChartEditor'
import { isRichTextbox } from '@/extension/object/Textbox'
import { MathFormula } from '@/extension/object/Math'
import { Chart } from '@/extension/chart'
import { getTableFromObject, commitTableChange, startTableCellEditing, type Table } from '@/extension/table'
import { check } from '@/utils/check'
import { getImageDataURL } from '@/utils/image'
import type { BubbleItem, BubbleMenuEntry } from './types'

export type BubbleKind =
  | 'text' | 'image' | 'gif' | 'shape' | 'line' | 'code' | 'math' | 'chart' | 'table' | 'group' | 'selection' | 'element'

/** Element names (the same keys the right panel uses) to their menu */
const KIND_BY_NAME: Record<string, BubbleKind> = {
  [ElementNames.TEXTBOX]: 'text',
  [ElementNames.TEXT]: 'text',
  [ElementNames.ITEXT]: 'text',
  [ElementNames.INPUTTEXT]: 'text',
  [ElementNames.VERTICALTEXT]: 'text',
  [ElementNames.ARCTEXT]: 'text',
  [ElementNames.IMAGE]: 'image',
  [ElementNames.SVGIMAGE]: 'image',
  [ElementNames.CROPIMAGE]: 'image',
  [ElementNames.MASK]: 'image',
  [ElementNames.GIFIMAGE]: 'gif',
  [ElementNames.PATH]: 'shape',
  [ElementNames.RECT]: 'shape',
  [ElementNames.ELLIPSE]: 'shape',
  [ElementNames.POLYLINE]: 'shape',
  [ElementNames.CIRCLE]: 'shape',
  [ElementNames.LINE]: 'line',
  [ElementNames.ARROW]: 'line',
  [ElementNames.QRCODE]: 'code',
  [ElementNames.BARCODE]: 'code',
  [ElementNames.MATH]: 'math',
  [ElementNames.CHART]: 'chart',
  [ElementNames.TABLE]: 'table',
  [ElementNames.GROUP]: 'group',
  [ElementNames.ACTIVE]: 'selection',
}

export const KIND_LABELS: Record<BubbleKind, string> = {
  text: 'Text', image: 'Image', gif: 'GIF', shape: 'Shape', line: 'Line', code: 'Code', math: 'Formula',
  chart: 'Chart', table: 'Table', group: 'Group', selection: 'Selection', element: 'Element',
}

export const getBubbleKind = (obj: FabricObject): BubbleKind => {
  if (obj instanceof MathFormula) return 'math'
  if (obj instanceof Chart) return 'chart'
  if (getTableFromObject(obj)) return 'table'
  const name = String((obj as any).name || obj.type || '').toLowerCase()
  return KIND_BY_NAME[name] ?? (check.isTextObject(obj) ? 'text' : 'element')
}

const SEPARATOR: BubbleItem = { kind: 'separator' }

const ALIGN_OPTIONS = [
  { value: 'left', label: 'Align left', icon: AlignLeft },
  { value: 'center', label: 'Center', icon: AlignCenter },
  { value: 'right', label: 'Align right', icon: AlignRight },
  { value: 'justify', label: 'Justify', icon: AlignJustify },
] as const

/** Same commands and labels as the canvas context menu */
const SELECTION_ALIGN = [
  { command: AlignCommand.LEFT, label: 'Left', icon: AlignStartHorizontal },
  { command: AlignCommand.HORIZONTAL, label: 'Center Horizontally', icon: AlignCenterHorizontal },
  { command: AlignCommand.RIGHT, label: 'Right', icon: AlignEndHorizontal },
  { command: AlignCommand.TOP, label: 'Top', icon: AlignStartVertical },
  { command: AlignCommand.VERTICAL, label: 'Center Vertically', icon: AlignCenterVertical },
  { command: AlignCommand.BOTTOM, label: 'Bottom', icon: AlignEndVertical },
]

const isBoldWeight = (weight: unknown) => weight === 'bold' || Number(weight) >= 600
const colorOf = (value: unknown, fallback = '#000000') => (typeof value === 'string' && value ? value : fallback)

const pickFile = (accept: string, onFile: (file: File) => void) => {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.onchange = () => {
    const file = input.files?.[0]
    if (file) onFile(file)
  }
  input.click()
}

/**
 * The bubble menu's items for the selected element: each kind of element
 * gets its own main actions, followed by the actions every element shares.
 * `version` is bumped by the menu whenever the element may have changed,
 * since Fabric objects aren't reactive.
 */
export default function useBubbleItems(target: ShallowRef<FabricObject | null>, version: Ref<number>) {
  const mainStore = useMainStore()
  const templatesStore = useTemplatesStore()
  const {
    lockElement, deleteElement, copyElement, duplicateElement, downloadElementAsFormat, combineElements, uncombineElements,
  } = useHandleElement()
  const { alignElement, layerElement } = useHandleTool()
  const rich = useRichText()
  const { openEdit: openMathEditor } = useMathEditor()
  const { openEdit: openChartEditor } = useChartEditor()

  const bump = () => {
    version.value++
  }

  /** Applies a change and records it for undo / autosave */
  const modify = (obj: FabricObject, options: Record<string, any>) => {
    templatesStore.modifedElement(obj, options)
    bump()
  }

  // Color pickers fire continuously while dragging: show each color straight
  // away, record the change once the picker settles. Recorded like the shape
  // panel does, through `object:modified`, which (unlike `modifedElement`)
  // doesn't select the element again if the selection moved on meanwhile.
  const pending = new Set<FabricObject>()
  const commitColors = debounce(() => {
    pending.forEach((obj) => obj.canvas?.fire('object:modified', { target: obj } as any))
    pending.clear()
    bump()
  }, 300)
  const setColorLive = (obj: FabricObject, options: Record<string, any>) => {
    obj.set(options)
    obj.canvas?.requestRenderAll()
    pending.add(obj)
    commitColors()
  }
  // Rich text records history on every command, so its color is throttled instead
  const setRichColor = debounce((textbox: FabricObject, color: string) => {
    if (rich.textbox.value === textbox) rich.setColor(color)
  }, 120, { maxWait: 240 })

  /** Records pending color changes now (selection change, unmount) */
  const flush = () => {
    commitColors.flush()
    setRichColor.flush()
  }

  // ─── Shared ───

  const flipItems = (obj: FabricObject): BubbleItem[] => [
    { kind: 'button', label: 'Flip horizontal', icon: FlipHorizontal2, onClick: () => modify(obj, { flipX: !obj.flipX }) },
    { kind: 'button', label: 'Flip vertical', icon: FlipVertical2, onClick: () => modify(obj, { flipY: !obj.flipY }) },
  ]

  const downloadMenu = (): BubbleItem => ({
    kind: 'menu',
    label: 'Download',
    icon: Download,
    entries: [
      { label: 'PNG', onSelect: () => downloadElementAsFormat('png') },
      { label: 'JPEG', onSelect: () => downloadElementAsFormat('jpeg') },
      { label: 'SVG', onSelect: () => downloadElementAsFormat('svg') },
    ],
  })

  const commonItems = (obj: FabricObject): BubbleItem[] => {
    const id = (obj as any).id as string
    const more: Array<BubbleMenuEntry | 'separator'> = [
      { label: 'Bring to front', icon: BringToFront, onSelect: () => layerElement(LayerCommand.TOP) },
      { label: 'Bring forward', icon: ArrowUp, onSelect: () => layerElement(LayerCommand.UP) },
      { label: 'Send backward', icon: ArrowDown, onSelect: () => layerElement(LayerCommand.DOWN) },
      { label: 'Send to back', icon: SendToBack, onSelect: () => layerElement(LayerCommand.BOTTOM) },
      'separator',
      { label: 'Copy', icon: Copy, onSelect: copyElement },
      { label: 'Download PNG', icon: Download, onSelect: () => downloadElementAsFormat('png') },
    ]
    return [
      SEPARATOR,
      { kind: 'button', label: 'Duplicate', icon: CopyPlus, onClick: duplicateElement },
      // Locking keeps the element selected without an event: refresh to show Unlock
      { kind: 'button', label: 'Lock', icon: Lock, onClick: () => { lockElement(id, true); bump() } },
      { kind: 'button', label: 'Delete', icon: Trash2, danger: true, onClick: () => deleteElement(id) },
      { kind: 'menu', label: 'More', icon: Ellipsis, entries: more },
    ]
  }

  // ─── Per element ───

  const textItems = (obj: FabricObject): BubbleItem[] => {
    const o = obj as any
    const textbox = isRichTextbox(obj) ? obj : null
    // Rich text boxes report their whole-box formatting; other text objects keep it on the object
    const state = textbox ? rich.state.value : null
    const bold = state ? !!state.bold : isBoldWeight(o.fontWeight)
    const italic = state ? !!state.italic : o.fontStyle === 'italic'
    const underline = state ? !!state.underline : !!o.underline
    const fill = colorOf(state?.fill ?? o.fill)
    const align: string = state?.align ?? o.textAlign ?? 'left'
    const alignIcon = ALIGN_OPTIONS.find((option) => option.value === align)?.icon ?? AlignLeft

    const setWeight = (weight: string) => {
      mainStore.ensureFontLoaded(o.fontFamily, weight === '400' ? 'regular' : weight)
      modify(obj, { fontWeight: weight })
    }

    const editItems: BubbleItem[] = typeof o.enterEditing === 'function'
      ? [
          {
            kind: 'button', label: 'Edit text', icon: PenLine, text: 'Edit',
            onClick: () => {
              o.enterEditing()
              o.selectAll?.()
              obj.canvas?.requestRenderAll()
            },
          },
          SEPARATOR,
        ]
      : []

    return [
      ...editItems,
      {
        kind: 'button', label: 'Bold', icon: Bold, active: bold,
        onClick: () => (textbox ? rich.toggleBold() : setWeight(bold ? '400' : '700')),
      },
      {
        kind: 'button', label: 'Italic', icon: Italic, active: italic,
        onClick: () => (textbox ? rich.toggleItalic() : modify(obj, { fontStyle: italic ? 'normal' : 'italic' })),
      },
      {
        kind: 'button', label: 'Underline', icon: Underline, active: underline,
        onClick: () => (textbox ? rich.toggleUnderline() : modify(obj, { underline: !underline })),
      },
      {
        kind: 'color', label: 'Text color', icon: Baseline, value: fill,
        onInput: (color) => (textbox ? setRichColor(textbox, color) : setColorLive(obj, { fill: color, color })),
      },
      {
        kind: 'menu', label: 'Alignment', icon: alignIcon,
        entries: ALIGN_OPTIONS.map((option) => ({
          label: option.label,
          icon: option.icon,
          checked: align === option.value,
          onSelect: () => (textbox ? rich.setAlign(option.value) : modify(obj, { textAlign: option.value })),
        })),
      },
    ]
  }

  const imageItems = (obj: FabricObject): BubbleItem[] => {
    const o = obj as any
    const items: BubbleItem[] = []
    if ('__isCropping' in o) {
      items.push({
        kind: 'button', label: 'Crop', icon: Crop, text: 'Crop',
        onClick: () => {
          // Same as the image panel's free crop
          obj.set({ __isCropping: true, clipPath: undefined, cropPath: undefined } as any)
          obj.canvas?.renderAll()
        },
      })
    }
    if (typeof o.setSrc === 'function') {
      items.push({
        kind: 'button', label: 'Replace image', icon: ImageUp,
        onClick: () => pickFile('image/*', async (file) => {
          const src = await getImageDataURL(file)
          await o.setSrc(src)
          obj.canvas?.requestRenderAll()
          templatesStore.updateElement({ id: o.id, props: { src } })
          bump()
        }),
      })
    }
    return [...items, ...flipItems(obj)]
  }

  const gifItems = (obj: FabricObject): BubbleItem[] => {
    const o = obj as any
    const playing = o.isPlaying !== false
    return [
      {
        kind: 'button', label: playing ? 'Pause' : 'Play', icon: playing ? Pause : Play,
        onClick: () => {
          if (playing) o.pause?.()
          else o.resume?.()
          bump()
        },
      },
      { kind: 'button', label: 'Restart', icon: RotateCcw, onClick: () => { o.restart?.(); bump() } },
      ...flipItems(obj),
    ]
  }

  const shapeItems = (obj: FabricObject): BubbleItem[] => {
    const o = obj as any
    const items: BubbleItem[] = [
      { kind: 'color', label: 'Fill', icon: PaintBucket, value: colorOf(o.fill), onInput: (color) => setColorLive(obj, { fill: color }) },
      {
        kind: 'color', label: 'Border', icon: Square, value: colorOf(o.stroke),
        // A border without width wouldn't show: give it one
        onInput: (color) => setColorLive(obj, o.stroke && o.strokeWidth > 0 ? { stroke: color } : { stroke: color, strokeWidth: o.strokeWidth > 0 ? o.strokeWidth : 2 }),
      },
    ]
    // Only shapes built on our Path class have an editable outline
    if (typeof o.enterPointEditing === 'function') {
      items.push({
        kind: 'button', label: o.isEditingPoints ? 'Done editing points' : 'Edit points', icon: Spline, active: !!o.isEditingPoints,
        onClick: () => {
          if (o.isEditingPoints) o.exitPointEditing()
          else o.enterPointEditing()
          bump()
        },
      })
    }
    return [...items, ...flipItems(obj)]
  }

  const lineItems = (obj: FabricObject): BubbleItem[] => {
    const o = obj as any
    const dashed = Array.isArray(o.strokeDashArray) && o.strokeDashArray.length > 0
    const items: BubbleItem[] = [
      { kind: 'color', label: 'Line color', icon: Paintbrush, value: colorOf(o.stroke), onInput: (color) => setColorLive(obj, { stroke: color }) },
      {
        kind: 'button', label: 'Dashed', icon: SquareDashed, active: dashed,
        onClick: () => modify(obj, { strokeDashArray: dashed ? null : [6, 6] }),
      },
    ]
    if (typeof o.setLineMode === 'function') {
      const arrow = o.endStyle === 'arrow'
      items.push({
        kind: 'button', label: 'Arrowhead', icon: MoveRight, active: arrow,
        onClick: () => {
          const endStyle = arrow ? '' : 'arrow'
          o.setLineMode(endStyle, 'end')
          modify(obj, { endStyle })
        },
      })
    }
    return items
  }

  const tableItems = (table: Table): BubbleItem[] => {
    const withTable = (fn: (t: Table) => void) => {
      fn(table)
      commitTableChange(table)
      bump()
    }
    return [
      {
        kind: 'button', label: 'Edit cell', icon: PenLine, text: 'Edit',
        onClick: () => {
          const cell = table._selectedCells[0] ?? { row: 0, col: 0 }
          startTableCellEditing(table, cell.row, cell.col)
        },
      },
      SEPARATOR,
      {
        kind: 'button', label: 'Insert row below', icon: BetweenHorizontalEnd,
        onClick: () => withTable((t) => {
          const range = t.getSelectionRange()
          const row = range ? range.maxRow + 1 : t.rows
          t.addRow(row)
          t.selectCell(row, range?.minCol ?? 0)
        }),
      },
      {
        kind: 'button', label: 'Insert column right', icon: BetweenVerticalEnd,
        onClick: () => withTable((t) => {
          const range = t.getSelectionRange()
          const col = range ? range.maxCol + 1 : t.cols
          t.addColumn(col)
          t.selectCell(range?.minRow ?? 0, col)
        }),
      },
      {
        kind: 'button', label: 'Merge cells', icon: TableCellsMerge, disabled: !table.canMergeSelection(),
        onClick: () => withTable((t) => t.mergeSelection()),
      },
    ]
  }

  const selectionItems = (obj: FabricObject): BubbleItem[] => [
    { kind: 'button', label: 'Group', icon: Group, text: 'Group', onClick: combineElements },
    {
      kind: 'menu', label: 'Align', icon: AlignCenterHorizontal,
      entries: SELECTION_ALIGN.map(({ command, label, icon }) => ({ label, icon, onSelect: () => alignElement(command) })),
    },
    SEPARATOR,
    {
      kind: 'button', label: 'Delete', icon: Trash2, danger: true,
      // Copied first: deleting discards the selection the objects belong to
      onClick: () => [...(obj as any).getObjects()].forEach((item: any) => deleteElement(item.id)),
    },
  ]

  const items = computed<BubbleItem[]>(() => {
    void version.value
    const obj = target.value
    if (!obj) return []
    const o = obj as any

    // A locked element only offers to unlock it, like the context menu
    if (o.lockMovementX && o.lockMovementY) {
      return [{ kind: 'button', label: 'Unlock', icon: Unlock, text: 'Unlock', onClick: () => { lockElement(o.id, false); bump() } }]
    }

    switch (getBubbleKind(obj)) {
      case 'text': return [...textItems(obj), ...commonItems(obj)]
      case 'image': return [...imageItems(obj), ...commonItems(obj)]
      case 'gif': return [...gifItems(obj), ...commonItems(obj)]
      case 'shape': return [...shapeItems(obj), ...commonItems(obj)]
      case 'line': return [...lineItems(obj), ...commonItems(obj)]
      case 'code': return [downloadMenu(), ...commonItems(obj)]
      case 'math':
        return [{ kind: 'button', label: 'Edit formula', icon: Sigma, text: 'Edit formula', onClick: () => openMathEditor(obj as MathFormula) }, ...commonItems(obj)]
      case 'chart':
        return [{ kind: 'button', label: 'Edit chart data', icon: ChartColumn, text: 'Edit data', onClick: () => openChartEditor(obj as Chart) }, ...commonItems(obj)]
      case 'table': {
        const table = getTableFromObject(obj)
        return table ? [...tableItems(table), ...commonItems(obj)] : commonItems(obj).slice(1)
      }
      case 'group':
        return [{ kind: 'button', label: 'Ungroup', icon: Ungroup, text: 'Ungroup', onClick: uncombineElements }, ...commonItems(obj)]
      case 'selection': return selectionItems(obj)
      default: return commonItems(obj).slice(1)
    }
  })

  return { items, flush }
}
