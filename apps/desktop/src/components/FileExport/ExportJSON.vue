<template>
  <div class="flex flex-col gap-6 p-6">
    <!-- Format Info Section -->
    <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
      <div class="flex items-center justify-between">
        <h3 class="text-[11px] font-semibold text-prop-title select-none">
          <div class="w-2 h-2 bg-yellow-600 rounded-sm"></div>
          JSON Export
        </h3>
        <Badge variant="outline" class="text-[11px] px-2 py-0.5">Data Format</Badge>
      </div>
      <p class="text-[11px] text-prop-label leading-relaxed">
        Export your complete design data as JSON format. This file contains all project information including layers, properties, and settings for backup and version control.
      </p>
    </div>

    <!-- Capabilities Section -->
    <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
      <h3 class="text-[11px] font-semibold text-prop-title select-none">
        <div class="w-2 h-2 bg-teal-600 rounded-sm"></div>
        Capabilities
      </h3>
      <div class="text-[11px] space-y-2 text-prop-label">
        <div class="flex items-start gap-2">
          <span class="w-4 h-4 flex items-center justify-center bg-prop-box rounded text-[10px] font-bold flex-shrink-0 mt-0.5">✓</span>
          <span>Complete project structure with all layer data</span>
        </div>
        <div class="flex items-start gap-2">
          <span class="w-4 h-4 flex items-center justify-center bg-prop-box rounded text-[10px] font-bold flex-shrink-0 mt-0.5">✓</span>
          <span>Import/export for backup and version control</span>
        </div>
        <div class="flex items-start gap-2">
          <span class="w-4 h-4 flex items-center justify-center bg-prop-box rounded text-[10px] font-bold flex-shrink-0 mt-0.5">✓</span>
          <span>Compatible with external tools and scripts</span>
        </div>
        <div class="flex items-start gap-2">
          <span class="w-4 h-4 flex items-center justify-center bg-prop-box rounded text-[10px] font-bold flex-shrink-0 mt-0.5">✓</span>
          <span>Full layer hierarchy and property information</span>
        </div>
      </div>
    </div>

    <!-- File Info Section -->
    <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
      <h3 class="text-[11px] font-semibold text-prop-title select-none">
        <div class="w-2 h-2 bg-pink-600 rounded-sm"></div>
        File Information
      </h3>
      <div class="grid grid-cols-2 gap-2 text-[11px]">
        <div class="p-2 rounded bg-background/50 border border-border/30">
          <div class="font-semibold text-prop-value">Format</div>
          <div class="text-prop-label">JSON (.json)</div>
        </div>
        <div class="p-2 rounded bg-background/50 border border-border/30">
          <div class="font-semibold text-prop-value">Compression</div>
          <div class="text-prop-label">Standard</div>
        </div>
      </div>
    </div>

    <!-- Warning Section -->
    <div class="space-y-2 rounded-[8px] bg-prop-box p-3">
      <div class="text-[11px] space-y-1 text-prop-label">
        <div class="flex items-start gap-2">
          <span class="font-bold mt-0.5">⚠</span>
          <span>Large projects may create large JSON files. Live preview has been disabled to prevent performance issues with files larger than 25MB.</span>
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="flex gap-3 pt-4">
      <Button class="flex-1 h-10" @click="exportJSON()">Export JSON</Button>
      <Button variant="outline" class="h-10 px-6" @click="emit('close')">Close</Button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import useCanvasExport from '@/hooks/useCanvasExport'

const emit = defineEmits<{
  (event: 'close'): void
}>()

const { exportJSON } = useCanvasExport()
</script>