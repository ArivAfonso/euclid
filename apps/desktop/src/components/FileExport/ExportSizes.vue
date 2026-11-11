<template>
  <!--
    Figma's export sizes: one row per size, each a scale ("2x", "1920w",
    "1080h", typed or picked), the suffix its files get, and the pixel size
    it comes out at. + adds a size; every size is exported.
  -->
  <div class="space-y-1.5">
    <div class="flex h-6 items-center justify-between">
      <span class="flex items-center gap-1.5 text-[11px] text-prop-label select-none">
        <Scaling class="h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon" />Sizes
      </span>
      <button type="button" :class="ICON_BUTTON_CLASS" title="Add a size" aria-label="Add a size" @click="emit('add')"><Plus /></button>
    </div>

    <div v-for="(size, i) in sizes" :key="size.id" class="flex min-w-0 items-center gap-1.5">
      <!-- Scale: a filled box with its presets right after the value -->
      <div
        class="flex h-6 w-[76px] shrink-0 items-center rounded-[5px] border bg-prop-box pl-2 pr-0.5 transition-colors focus-within:bg-transparent"
        :class="size.spec ? 'border-transparent hover:border-prop-border focus-within:border-prop-border-strong' : 'border-red-500/60'"
      >
        <input
          :value="size.scale"
          type="text"
          spellcheck="false"
          autocomplete="off"
          class="h-full min-w-0 flex-1 bg-transparent text-[11px] tabular-nums text-prop-value outline-none"
          :aria-label="`Size ${i + 1}`"
          title="A scale (2x), a width (1920w) or a height (1080h)"
          @input="emit('scale', size.id, ($event.target as HTMLInputElement).value)"
          @keydown.stop
        />
        <Popover>
          <PopoverTrigger as-child>
            <button
              type="button"
              tabindex="-1"
              class="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] text-prop-icon hover:bg-prop-hover hover:text-prop-value data-[state=open]:text-prop-value"
              :aria-label="`Size ${i + 1} presets`"
            ><ChevronDown class="h-3 w-3 stroke-[2]" /></button>
          </PopoverTrigger>
          <PopoverContent class="w-[92px] p-1" align="start" side="bottom" :side-offset="4">
            <div class="max-h-[240px] space-y-px overflow-y-auto">
              <PopoverClose
                v-for="preset in SCALE_PRESETS"
                :key="preset"
                as="button"
                type="button"
                class="w-full rounded px-2 py-1 text-left text-xs tabular-nums hover:bg-accent"
                :class="preset === size.scale && 'bg-accent'"
                @click="emit('scale', size.id, preset)"
              >{{ preset }}</PopoverClose>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <input
        :value="size.suffix"
        type="text"
        spellcheck="false"
        autocomplete="off"
        placeholder="Suffix"
        :class="TEXT_INPUT_CLASS"
        class="min-w-0 flex-1"
        :aria-label="`Size ${i + 1} file suffix`"
        title="Added to the file name, like @2x"
        @input="emit('suffix', size.id, ($event.target as HTMLInputElement).value)"
        @keydown.stop
      />

      <span
        class="w-[70px] shrink-0 truncate text-right font-mono text-[10px] tabular-nums"
        :class="dimensions[i]?.capped ? 'text-amber-500' : 'text-prop-label'"
        :title="dimensions[i]?.capped ? 'Reduced to stay within the largest image this app can make' : 'Size in pixels'"
      >{{ dimensions[i] ? `${dimensions[i]!.width}×${dimensions[i]!.height}` : '—' }}</span>

      <button
        type="button"
        :class="ICON_BUTTON_CLASS"
        :disabled="sizes.length <= 1"
        :aria-label="`Remove size ${i + 1}`"
        title="Remove this size"
        @click="emit('remove', size.id)"
      ><Minus /></button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { PopoverClose } from 'reka-ui'
import { ChevronDown, Minus, Plus, Scaling } from 'lucide-vue-next'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ICON_BUTTON_CLASS, TEXT_INPUT_CLASS } from '@/components/PropertyPanel'
import { SCALE_PRESETS, type ExportSize, type ScaleSpec } from '@/utils/export/exportOptions'

defineProps<{
  sizes: (ExportSize & { spec: ScaleSpec | null })[]
  /** Pixel size per row, null when it can't be worked out yet */
  dimensions: ({ width: number; height: number; capped: boolean } | null)[]
}>()

const emit = defineEmits<{
  add: []
  remove: [id: string]
  scale: [id: string, value: string]
  suffix: [id: string, value: string]
}>()
</script>
