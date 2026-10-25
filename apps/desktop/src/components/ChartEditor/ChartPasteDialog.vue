<template>
  <Dialog :open="open" @update:open="(v) => emit('update:open', v)">
    <CrispDialogContent class="flex flex-col gap-3 p-6" :max-width="768">
     <!-- Listeners on DialogContent itself don't attach (it renders a portal), so keys are caught here. -->
     <div class="flex min-h-0 flex-1 flex-col gap-3" @keydown="stopUnlessEscape">
      <DialogHeader class="border-b pb-2">
        <DialogTitle class="text-2xl text-foreground font-extralight flex items-center gap-2" style="font-family: 'Editorial New', serif;">
          <div class="w-2 h-2 bg-red-600 rounded-sm"></div>
          Paste data
        </DialogTitle>
        <DialogDescription class="text-xs">
          Paste cells from Excel, Google Sheets or Numbers, or any CSV / TSV text. It replaces the current table.
        </DialogDescription>
      </DialogHeader>

      <Textarea
        v-model="text"
        placeholder="Month,Revenue,Cost&#10;Jan,42,30&#10;Feb,58,35"
        class="min-h-[140px] font-mono text-[11px]"
        spellcheck="false"
      />

      <div class="flex flex-wrap items-center gap-4">
        <div class="flex items-center gap-2">
          <Switch :checked="header" @update:checked="(v: boolean) => { header = v; headerTouched = true }" />
          <Label class="text-xs font-normal">First row is the header</Label>
        </div>
        <div class="flex items-center gap-2">
          <Label class="text-xs text-muted-foreground">Separator</Label>
          <ToggleGroup type="single" variant="outline" :model-value="delimiter" class="gap-1" @update:model-value="(v) => v && (delimiter = String(v))">
            <ToggleGroupItem v-for="opt in DELIMITERS" :key="opt.value" :value="opt.value" class="h-7 px-2 text-[11px]">{{ opt.label }}</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-auto rounded-md border border-border">
        <table v-if="preview.rows.length || preview.headers.some(Boolean)" class="w-full border-collapse text-[11px]">
          <thead>
            <tr>
              <th v-for="(h, c) in preview.headers" :key="c" class="sticky top-0 border-b border-r border-border bg-muted px-2 py-1 text-left font-semibold">{{ h || '—' }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, r) in preview.rows.slice(0, 12)" :key="r">
              <td v-for="(v, c) in row" :key="c" class="border-b border-r border-border px-2 py-1 truncate max-w-[180px]">{{ v }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="p-6 text-center text-xs text-muted-foreground">The table preview appears here.</p>
      </div>
      <p class="text-[10px] text-muted-foreground font-mono">{{ preview.rows.length }} rows × {{ preview.headers.length }} columns<template v-if="preview.rows.length > 12"> · showing the first 12</template></p>

      <DialogFooter>
        <Button variant="outline" size="sm" @click="emit('update:open', false)">Cancel</Button>
        <Button size="sm" :disabled="!text.trim()" @click="confirm"><ClipboardPaste class="mr-1.5 h-3.5 w-3.5" />Use this data</Button>
      </DialogFooter>
     </div>
    </CrispDialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { ClipboardPaste } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import CrispDialogContent from './CrispDialogContent.vue'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { ChartData } from '@/utils/chart/types'
import { detectDelimiter, looksLikeHeader, matrixToData, parseDelimited } from '@/utils/chart/data'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [open: boolean]; confirm: [data: ChartData] }>()

const DELIMITERS = [
  { value: 'auto', label: 'Auto' },
  { value: ',', label: 'Comma' },
  { value: '\t', label: 'Tab' },
  { value: ';', label: 'Semicolon' },
  { value: '|', label: 'Pipe' },
]

const text = ref('')
const header = ref(true)
const headerTouched = ref(false)
const delimiter = ref('auto')

const matrix = computed(() => {
  if (!text.value.trim()) return []
  return parseDelimited(text.value, delimiter.value === 'auto' ? detectDelimiter(text.value) : delimiter.value)
})

// Guess the header row until the user decides.
watch(matrix, (m) => {
  if (!headerTouched.value) header.value = looksLikeHeader(m)
})

const preview = computed<ChartData>(() => (matrix.value.length ? matrixToData(matrix.value, header.value) : { headers: [], rows: [] }))

watch(() => props.open, async (open) => {
  if (!open) return
  text.value = ''
  headerTouched.value = false
  delimiter.value = 'auto'
  // Start from what's on the clipboard, but only when reading it won't prompt.
  try {
    const permission = await navigator.permissions?.query({ name: 'clipboard-read' as PermissionName })
    if (permission?.state !== 'granted') return
    const clip = await navigator.clipboard?.readText?.()
    if (clip && /[\t,;\n]/.test(clip) && !text.value) text.value = clip
  } catch {
    /* clipboard read not permitted: the user pastes into the box */
  }
})

const confirm = () => {
  if (!matrix.value.length) return
  emit('confirm', preview.value)
  emit('update:open', false)
}

const stopUnlessEscape = (e: KeyboardEvent) => {
  if (e.key !== 'Escape') e.stopPropagation()
}
</script>
