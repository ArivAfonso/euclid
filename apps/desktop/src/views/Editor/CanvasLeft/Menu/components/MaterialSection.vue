<template>
  <div class="flex h-full flex-col">
    <div :class="PANEL_BAR_CLASS">
      <PropSearch v-model="searchTerm" placeholder="Search shapes and lines" />
      <FileInput @change="drawMaterial">
        <button type="button" :class="ICON_BUTTON_CLASS" title="Upload SVG" aria-label="Upload SVG">
          <Upload />
        </button>
      </FileInput>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <template v-if="hasVisibleMaterials">
        <PanelSection v-if="filteredLineGroups.length" title="Lines" collapsible>
          <LineSection :groups="filteredLineGroups" @select="drawLine" />
        </PanelSection>
        <PanelSection v-if="filteredShapeGroups.length" title="Shapes" collapsible>
          <PathSection :categories="filteredShapeGroups" @select="drawPath" />
        </PanelSection>
      </template>

      <p v-else class="px-4 py-6 text-center" :class="HINT_CLASS">No shapes or lines match your search.</p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Upload } from 'lucide-vue-next'

import { HINT_CLASS, ICON_BUTTON_CLASS, PANEL_BAR_CLASS, PanelSection, PropSearch } from '@/components/PropertyPanel'
import FileInput from '@/components/FileInput.vue'
import { PathPoolItem, LinePoolItem } from '@/types/elements'
import { Object as FabricObject, loadSVGFromString } from 'fabric'
import { getImageText } from '@/utils/image'
import useCanvas from '@/views/Canvas/useCanvas'
import LineSection from './MaterialComponents/LineSection.vue'
import PathSection from './MaterialComponents/PathSection.vue'
import useHandleCreate from '@/hooks/useHandleCreate'
import { PathShapeLibs } from '@/configs/shape'
import { PathLineLibs } from '@/configs/lines'



const { createLineElement, createPathElement } = useHandleCreate()
const searchTerm = ref('')

const normalizeSearchText = (value: string) => value.trim().toLowerCase()

const shapeFormulaLabels: Record<string, string> = {
  roundRect: 'rounded rectangle',
  roundRectDiagonal: 'rounded rectangle diagonal',
  roundRectSingle: 'rounded rectangle single',
  roundRectSameSide: 'rounded rectangle same side',
  cutRectDiagonal: 'cut rectangle diagonal',
  cutRectSingle: 'cut rectangle single',
  cutRectSameSide: 'cut rectangle same side',
  message: 'message bubble',
  roundMessage: 'rounded message bubble',
  L: 'l shape',
  ringRect: 'ring rectangle',
  plus: 'plus',
  triangle: 'triangle',
  parallelogramLeft: 'left parallelogram',
  parallelogramRight: 'right parallelogram',
  trapezoid: 'trapezoid',
  bullet: 'bullet',
  indicator: 'indicator',
}

const matchesSearch = (haystack: string) => {
  const term = normalizeSearchText(searchTerm.value)
  if (!term) return true
  return normalizeSearchText(haystack).includes(term)
}

const filteredShapeGroups = computed(() => {
  const term = normalizeSearchText(searchTerm.value)
  if (!term) return PathShapeLibs

  return PathShapeLibs
    .map((category) => {
      const categoryMatches = matchesSearch(category.type)
      if (categoryMatches) return category

      const children = category.children.filter((item, index) => {
        const itemLabels = [
          category.type,
          `shape ${index + 1}`,
          item.pathFormula ? shapeFormulaLabels[item.pathFormula] || item.pathFormula : '',
          item.pathFormula || '',
          item.special ? 'special' : '',
          item.outlined ? 'outlined' : '',
        ].filter(Boolean).join(' ')

        return matchesSearch(itemLabels)
      })

      return {
        ...category,
        children,
      }
    })
    .filter((category) => category.children.length > 0)
})

const filteredLineGroups = computed(() => {
  const term = normalizeSearchText(searchTerm.value)
  if (!term) return PathLineLibs

  return PathLineLibs
    .map((group) => {
      const groupMatches = matchesSearch(group.type)
      if (groupMatches) return group

      const children = group.children.filter((line) => {
        const itemLabels = [
          group.type,
          line.style,
          line.points.join(' '),
          line.isBroken ? 'broken' : '',
          line.isCurve ? 'curve' : '',
          line.isCubic ? 'cubic' : '',
          line.isElbow ? 'elbow elbowed connector' : '',
        ].filter(Boolean).join(' ')

        return matchesSearch(itemLabels)
      })

      return {
        ...group,
        children,
      }
    })
    .filter((group) => group.children.length > 0)
})

const hasVisibleMaterials = computed(() => filteredLineGroups.value.length > 0 || filteredShapeGroups.value.length > 0)

const drawLine = (line: LinePoolItem) => {
  const strokeDashArray: [number, number] | undefined =
    line.style === 'dashed' ? [6, 6] : undefined
  createLineElement(line.data, line.points[0], line.points[1], strokeDashArray, Boolean(line.isCurve), Boolean(line.isCubic), Boolean(line.isElbow))
}

const drawPath = (shape: PathPoolItem) => {
  createPathElement(shape.path)
}

const svgCallback = (_element: Element, fabricObject: FabricObject) => {
  const [canvas] = useCanvas()
  canvas.add(fabricObject)
}

const drawMaterial = async (files: FileList | File[]) => {
  const fileArray = Array.isArray(files) ? files : Array.from(files)
  const materialFile = fileArray[0]
  const [canvas] = useCanvas()
  if (!materialFile) return
  const dataText = await getImageText(materialFile)
  await loadSVGFromString(dataText, svgCallback)
  canvas.renderAll()
}
</script>
