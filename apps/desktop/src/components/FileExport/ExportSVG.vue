<template>
  <div class="flex flex-col gap-6 p-6">
    <!-- Format Info Section -->
    <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
      <div class="flex items-center justify-between">
        <h3 class="text-[11px] font-semibold text-prop-title select-none">
          SVG Export
        </h3>
        <Badge variant="outline" class="text-[11px] px-2 py-0.5">Vector Format</Badge>
      </div>
      <p class="text-[11px] text-prop-label leading-relaxed">
        SVG (Scalable Vector Graphics) is a vector format that scales to any size without quality loss. Perfect for web, print, and further editing.
      </p>
    </div>

    <!-- Preview Section -->
    <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
      <div class="flex items-center justify-between">
        <h3 class="text-[11px] font-semibold text-prop-title select-none">
          <div class="w-2 h-2 bg-cyan-600 rounded-sm"></div>
          Preview
        </h3>
        <Badge variant="secondary" class="text-[11px] px-2 py-0.5">Live</Badge>
      </div>
      <div class="svg-preview rounded border border-prop-border bg-background overflow-auto min-h-[200px] max-h-[300px]">
        <div v-html="svgHtml" class="w-full h-full flex items-center justify-center p-4"></div>
      </div>
    </div>

    <!-- Benefits Section -->
    <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
      <h3 class="text-[11px] font-semibold text-prop-title select-none">
        Benefits
      </h3>
      <div class="text-[11px] space-y-2 text-prop-label">
        <div class="flex items-center gap-2">
          <span class="w-4 h-4 flex items-center justify-center bg-prop-box rounded text-[10px] font-bold">✓</span>
          <span>Infinitely scalable without quality loss</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="w-4 h-4 flex items-center justify-center bg-prop-box rounded text-[10px] font-bold">✓</span>
          <span>Fully editable in design tools and code</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="w-4 h-4 flex items-center justify-center bg-prop-box rounded text-[10px] font-bold">✓</span>
          <span>Lightweight file format</span>
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="flex gap-3 pt-4">
      <Button class="flex-1 h-10" @click="exportSVG()">Export SVG</Button>
      <Button variant="outline" class="h-10 px-6" @click="emit('close')">Close</Button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import useCanvasExport from '@/hooks/useCanvasExport'

const emit = defineEmits<{
  (event: 'close'): void
}>()

const { exportSVG, getSVGData } = useCanvasExport()

const svgHtml = computed(() => getSVGData())
</script>