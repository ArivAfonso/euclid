<template>
  <div
    class="grid overflow-hidden rounded-[2px]"
    :style="{
      gridTemplateColumns: `repeat(${cols}, 1fr)`,
      gap: '1px',
      backgroundColor: preset.cellStroke,
      border: `1px solid ${preset.cellStroke}`,
    }"
    aria-hidden="true"
  >
    <div
      v-for="index in rows * cols"
      :key="index"
      class="h-[7px]"
      :style="{ backgroundColor: cellFill(Math.floor((index - 1) / cols)) }"
    ></div>
  </div>
</template>

<script lang="ts" setup>
import type { TablePreset } from '@/configs/table'

const props = withDefaults(defineProps<{ preset: TablePreset; rows?: number; cols?: number }>(), {
  rows: 4,
  cols: 3,
})

const cellFill = (row: number) => {
  const { preset } = props
  if (preset.header && row === 0) return preset.header.fill
  if (preset.stripe && (row - (preset.header ? 1 : 0)) % 2 === 1) return preset.stripe
  return preset.cellFill
}
</script>
