<template>
  <form class="space-y-2" @submit.prevent="apply">
    <div class="flex items-center justify-between">
      <Label :for="inputId" class="text-xs font-medium">Link</Label>
      <span class="text-[10px] text-muted-foreground">{{ isMac ? '⌘' : 'Ctrl' }}+click a link to open it</span>
    </div>
    <Input
      :id="inputId"
      ref="inputRef"
      v-model="draft"
      placeholder="example.com, name@example.com…"
      autocomplete="off"
      spellcheck="false"
      class="h-7 border-transparent bg-muted text-xs"
      :class="{ 'ring-1 ring-destructive': error }"
      @update:model-value="error = ''"
    />
    <p v-if="error" class="text-[11px] text-destructive">{{ error }}</p>
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <Button v-if="current" type="button" variant="ghost" size="sm" class="h-7 gap-1 px-2 text-xs" @click="emit('open')">
          <ExternalLink class="!size-3.5" /> Open
        </Button>
        <Button v-if="current" type="button" variant="ghost" size="sm" class="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive" @click="emit('remove')">
          <Unlink class="!size-3.5" /> Remove
        </Button>
      </div>
      <Button type="submit" size="sm" class="h-7 px-3 text-xs">{{ current ? 'Update' : 'Apply' }}</Button>
    </div>
  </form>
</template>

<script lang="ts" setup>
import { nextTick, onMounted, ref } from 'vue'
import { ExternalLink, Unlink } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { normalizeLinkUrl } from '@/extension/text/textLinks'

const props = defineProps<{ current: string | null }>()
const emit = defineEmits<{ apply: [url: string]; remove: []; open: [] }>()

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const inputId = `link-${Math.random().toString(36).slice(2, 8)}`
const inputRef = ref<InstanceType<typeof Input>>()
const draft = ref(props.current ?? '')
const error = ref('')

onMounted(async () => {
  await nextTick()
  const el = (inputRef.value as any)?.$el as HTMLInputElement | undefined
  el?.focus()
  el?.select()
})

const apply = () => {
  const url = normalizeLinkUrl(draft.value)
  if (!url) {
    error.value = 'Enter a web address, email address or phone number'
    return
  }
  emit('apply', url)
}
</script>
