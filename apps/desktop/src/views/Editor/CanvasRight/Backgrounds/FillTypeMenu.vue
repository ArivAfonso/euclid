<template>
  <!-- Fill type picker for a section header: the current type's icon and name, then a menu -->
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <button
        type="button"
        :class="ICON_BUTTON_CLASS"
        class="gap-1.5 px-1.5"
        :aria-label="`Fill type: ${current.label}`"
      >
        <component :is="current.icon" />
        <span class="text-[11px]">{{ current.label }}</span>
        <ChevronDown class="!h-3 !w-3 !stroke-[2]" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-36">
      <DropdownMenuItem
        v-for="option in FILL_TYPES"
        :key="option.value"
        class="gap-2 text-xs text-prop-select"
        @select="option.value !== modelValue && emit('update:modelValue', option.value)"
      >
        <component :is="option.icon" class="h-3.5 w-3.5 text-muted-foreground" />
        {{ option.label }}
        <Check v-if="option.value === modelValue" class="ml-auto h-3.5 w-3.5" />
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { Check, ChevronDown, Grid3x3, Image } from 'lucide-vue-next'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { GradientFillIcon, ICON_BUTTON_CLASS, SolidFillIcon } from '@/components/PropertyPanel'

const props = defineProps<{ modelValue: number }>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

/** Ids match BackgroundFillMode in configs/background */
const FILL_TYPES = [
  { value: 0, label: 'Solid', icon: SolidFillIcon },
  { value: 2, label: 'Gradient', icon: GradientFillIcon },
  { value: 1, label: 'Image', icon: Image },
  { value: 3, label: 'Grid', icon: Grid3x3 },
]

const current = computed(() => FILL_TYPES.find((option) => option.value === props.modelValue) ?? FILL_TYPES[0])
</script>
