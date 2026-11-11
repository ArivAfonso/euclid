<template>
  <!-- Icon only: the icon stands in for the label (its text is the hover hint) -->
  <div v-if="iconOnly && compact" class="flex min-w-0 items-center gap-1.5" :title="label">
    <component :is="icon" v-if="icon" class="h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon" />
    <PropColor class="min-w-0 flex-1" :label="label" :model-value="modelValue" :disabled="disabled" @update:model-value="(value: string) => emit('update:modelValue', value)" />
  </div>

  <!-- In the compact right sidebar: a label + swatch/hex row -->
  <div v-else-if="compact" class="prop-field">
    <div class="prop-field-inner">
      <span class="prop-field-label" :title="label">{{ label }}</span>
      <div class="prop-field-control flex">
        <PropColor :label="label" :model-value="modelValue" :disabled="disabled" @update:model-value="(value: string) => emit('update:modelValue', value)" />
      </div>
    </div>
  </div>

  <div v-else :class="iconOnly ? 'flex min-w-0 items-center gap-2' : 'space-y-1'" :title="iconOnly ? label : undefined">
    <component :is="icon" v-if="iconOnly && icon" class="h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon" />
    <Label v-else-if="!iconOnly" class="text-[10px] text-muted-foreground flex items-center gap-1">
      <component :is="icon" v-if="icon" class="h-2.5 w-2.5" />{{ label }}
    </Label>
    <Popover>
      <PopoverTrigger as-child>
        <Button variant="outline" class="h-8 w-full justify-start text-xs font-normal px-2" :disabled="disabled">
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-4 h-4 shrink-0 rounded border border-border" :style="{ backgroundColor: modelValue || 'transparent' }"></div>
            <span class="text-xs font-mono truncate">{{ modelValue ? toHex(modelValue) : '—' }}</span>
          </div>
        </Button>
      </PopoverTrigger>
      <ColorPickerPopoverContent>
        <ColorPicker :modelValue="modelValue" @update:modelValue="(value: string) => emit('update:modelValue', value)" />
      </ColorPickerPopoverContent>
    </Popover>
  </div>
</template>

<script lang="ts" setup>
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import ColorPicker from '@/components/ColorPicker/index.vue'
import ColorPickerPopoverContent from '@/components/ColorPicker/ColorPickerPopoverContent.vue'
import { PropColor, useCompactPanel } from '@/components/PropertyPanel'
import { toHex } from '@/utils/color'

defineProps<{ label: string; modelValue: string; icon?: any; disabled?: boolean; iconOnly?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const compact = useCompactPanel()
</script>
