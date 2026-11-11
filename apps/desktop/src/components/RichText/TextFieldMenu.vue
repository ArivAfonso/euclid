<template>
  <DropdownMenuContent :align="align" class="w-56">
    <DropdownMenuLabel class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Insert field</DropdownMenuLabel>
    <DropdownMenuItem v-for="item in SIMPLE_FIELDS" :key="item.type" class="text-xs" @select="emit('insert', item.type)">
      <component :is="item.icon" class="mr-2 !size-3.5" />
      <span class="flex-1">{{ FIELD_LABELS[item.type] }}</span>
      <span class="ml-3 max-w-[90px] truncate text-[10px] text-muted-foreground">{{ preview(item.type) }}</span>
    </DropdownMenuItem>
    <DropdownMenuSub>
      <DropdownMenuSubTrigger class="text-xs">
        <Calendar class="mr-2 !size-3.5" />
        Date
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent class="w-52">
        <DropdownMenuItem v-for="format in DATE_FORMATS" :key="format" class="text-xs" @select="emit('insert', 'date', format)">
          {{ preview('date', format) }}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
    <DropdownMenuSeparator />
    <p class="px-2 py-1 text-[10px] leading-snug text-muted-foreground">
      Fields update themselves when pages change and when you print or export.
    </p>
  </DropdownMenuContent>
</template>

<script lang="ts" setup>
import { Calendar, Clock, FileText, Hash, Layers } from 'lucide-vue-next'
import {
  DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import { FIELD_LABELS, formatFieldValue, getFieldContext } from '@/extension/text/textFields'
import type { DateFieldFormat, FieldType } from '@/extension/text/richTextTypes'

withDefaults(defineProps<{ align?: 'start' | 'center' | 'end' }>(), { align: 'start' })
const emit = defineEmits<{ insert: [type: FieldType, format?: DateFieldFormat] }>()

const SIMPLE_FIELDS = [
  { type: 'page' as const, icon: Hash },
  { type: 'pages' as const, icon: Layers },
  { type: 'time' as const, icon: Clock },
  { type: 'title' as const, icon: FileText },
]
const DATE_FORMATS: DateFieldFormat[] = ['long', 'short', 'iso']

const preview = (type: FieldType, format?: DateFieldFormat) => {
  const context = getFieldContext() ?? { pageNumber: 1, pageCount: 1, title: '' }
  return formatFieldValue(type, context, format)
}
</script>
