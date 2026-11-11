<template>
  <Sheet v-model:open="isOpen">
    <SheetContent side="left" class="w-80">
      <SheetHeader>
        <SheetTitle>Keyboard Shortcuts</SheetTitle>
        <SheetDescription>Quick reference for all available shortcuts</SheetDescription>
      </SheetHeader>
      <div class="mt-4 max-h-[calc(100vh-110px)] space-y-4 overflow-y-auto pr-1">
        <template v-for="item in HOTKEY_DOC" :key="item.type">
          <div class="space-y-1">
            <h3 class="border-b border-prop-divider pb-1.5 text-[11px] font-semibold text-prop-title select-none">
              {{ item.type }}
            </h3>
            <div>
              <div
                v-for="hotkey in item.children"
                :key="hotkey.label"
                class="flex h-7 items-center justify-between gap-2 rounded-[5px] px-2 transition-colors hover:bg-prop-hover"
              >
                <span class="max-w-[160px] truncate text-[11px] text-prop-label">{{ hotkey.label }}</span>
                <kbd :class="KBD_CLASS">
                  {{ hotkey.value }}
                </kbd>
              </div>
            </div>
          </div>
        </template>
      </div>
    </SheetContent>
  </Sheet>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { HOTKEY_DOC } from '@/configs/hotkey'
import { KBD_CLASS } from '@/components/PropertyPanel'

const props = defineProps({
  hasHotkey: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits<{
  (event: 'update:hasHotkey', value: boolean): void
}>()

const isOpen = computed({
  get: () => props.hasHotkey,
  set: (value) => emit('update:hasHotkey', value)
})
</script>