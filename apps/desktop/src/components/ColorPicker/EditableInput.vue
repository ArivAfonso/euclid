<template>
  <div class="relative" :class="props.class">
    <!-- Live swatch, over a checkerboard so translucent colors show as translucent -->
    <span class="bg-checker pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 overflow-hidden rounded-[3px]">
      <span class="block h-full w-full rounded-[inherit] ring-1 ring-inset ring-black/10 dark:ring-white/10" :style="{ background: swatch }"></span>
    </span>
    <span class="pointer-events-none absolute left-[26px] top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">#</span>
    <Input
      :model-value="val"
      maxlength="8"
      spellcheck="false"
      aria-label="Hex color"
      class="h-7 border-transparent bg-muted pl-9 pr-2 font-mono text-xs uppercase"
      @update:model-value="handleInput"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, PropType } from 'vue'
import tinycolor, { ColorFormats } from 'tinycolor2'
import { Input } from '@/components/ui/input'

const props = defineProps({
  value: {
    type: Object as PropType<ColorFormats.RGBA>,
    required: true,
  },
  class: {
    type: String,
    default: '',
  },
})

const emit = defineEmits<{
  (event: 'colorChange', payload: ColorFormats.RGBA): void
}>()

const val = computed(() => {
  let _hex = ''
  if (props.value.a < 1) _hex = tinycolor(props.value).toHex8String().toUpperCase()
  else _hex = tinycolor(props.value).toHexString().toUpperCase()
  return _hex.replace('#', '')
})

const swatch = computed(() => tinycolor(props.value).toRgbString())

const handleInput = (value: string | number) => {
  const str = String(value)
  if (str.length >= 6) emit('colorChange', tinycolor(str).toRgb())
}
</script>
