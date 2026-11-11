<template>
  <!-- Rows inside the Text section: paragraph alignment and lists -->
  <template v-if="textbox && state">
    <PropRow label="Align">
      <div :class="ICON_GROUP_CLASS">
        <PropIconButton label="Align left (Ctrl+Shift+L)" :active="state.align === 'left'" @click="rich.setAlign('left')"><AlignLeft /></PropIconButton>
        <PropIconButton label="Center (Ctrl+Shift+E)" :active="state.align === 'center'" @click="rich.setAlign('center')"><AlignCenter /></PropIconButton>
        <PropIconButton label="Align right (Ctrl+Shift+R)" :active="state.align === 'right'" @click="rich.setAlign('right')"><AlignRight /></PropIconButton>
        <PropIconButton label="Justify (Ctrl+Shift+J)" :active="state.align === 'justify'" @click="rich.setAlign('justify')"><AlignJustify /></PropIconButton>
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>
    <PropRow label="Lists">
      <div :class="ICON_GROUP_CLASS">
        <PropIconButton label="Bulleted list (Ctrl+Shift+8)" :active="state.list?.type === 'bullet'" @click="rich.toggleList('bullet')"><List /></PropIconButton>
        <PropIconButton label="Numbered list (Ctrl+Shift+7)" :active="state.list?.type === 'number'" @click="rich.toggleList('number')"><ListOrdered /></PropIconButton>
        <PropIconButton label="Decrease indent (Shift+Tab in a list)" @click="rich.indent(-1)"><IndentDecrease /></PropIconButton>
        <PropIconButton label="Increase indent (Tab in a list)" @click="rich.indent(1)"><IndentIncrease /></PropIconButton>
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>
    <PropRow v-if="state.list" label="Marker">
      <PropSelect
        aria-label="List style"
        :model-value="state.list.style"
        :options="listStyleOptions"
        @update:model-value="(style) => style && rich.toggleList(state!.list!.type, style as any)"
      />
    </PropRow>
  </template>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, IndentDecrease, IndentIncrease, List, ListOrdered } from 'lucide-vue-next'
import { PropRow, PropSelect, PropIconButton, ICON_GROUP_CLASS } from '@/components/PropertyPanel'
import useRichText from '@/hooks/useRichText'
import { BULLET_STYLES, NUMBER_STYLES, formatNumber } from '@/extension/text/listMarkers'
import type { NumberStyle } from '@/extension/text/richTextTypes'

const rich = useRichText()
const { textbox, state } = rich

const listStyleOptions = computed(() => state.value?.list?.type === 'number'
  ? NUMBER_STYLES.map((style) => ({ value: style, label: `${[1, 2, 3].map((n) => formatNumber(n, style as NumberStyle)).join('. ')}.` }))
  : BULLET_STYLES.map((style) => ({ value: style, label: `${style}  ${style}  ${style}` })))
</script>
