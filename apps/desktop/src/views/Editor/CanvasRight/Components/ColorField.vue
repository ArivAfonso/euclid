<template>
  <div class="space-y-1">
    <Label class="text-[10px] text-muted-foreground flex items-center gap-1">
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
      <PopoverContent class="w-[256px]" align="end">
        <ColorPicker :modelValue="modelValue" @update:modelValue="(value: string) => emit('update:modelValue', value)" />
      </PopoverContent>
    </Popover>
  </div>
</template>

<script lang="ts" setup>
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import ColorPicker from '@/components/ColorPicker/index.vue'
import { toHex } from '@/utils/color'

defineProps<{ label: string; modelValue: string; icon?: any; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>
