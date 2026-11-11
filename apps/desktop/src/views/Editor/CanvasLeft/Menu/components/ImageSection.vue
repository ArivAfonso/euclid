<template>
  <div class="flex h-full flex-col">
    <!-- Tabs, like Figma's "File | Assets" -->
    <div :class="cn(PANEL_BAR_CLASS, 'px-2')" role="group" aria-label="Image sources">
      <button
        v-for="tab in TABS"
        :key="tab.value"
        type="button"
        :aria-pressed="activeTab === tab.value"
        :data-active="activeTab === tab.value || undefined"
        :class="TAB_CLASS"
        @click="activeTab = tab.value"
      >{{ tab.label }}</button>
    </div>

    <!-- Tab Content -->
    <div class="min-h-0 flex-1 overflow-hidden">
      <StockImageGallery v-if="activeTab === 'stock'" />
      <IconGallery v-else-if="activeTab === 'icons'" />
      <LogoGallery v-else-if="activeTab === 'logos'" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref } from 'vue'

import { PANEL_BAR_CLASS, TAB_CLASS } from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'

import StockImageGallery from './ImageComponents/StockImageGallery.vue'
import IconGallery from './ImageComponents/IconGallery.vue'
import LogoGallery from './ImageComponents/LogoGallery.vue'

type ImageTab = 'stock' | 'icons' | 'logos'

const TABS: { value: ImageTab; label: string }[] = [
  { value: 'stock', label: 'Images' },
  { value: 'icons', label: 'Icons' },
  { value: 'logos', label: 'Logos' },
]

const activeTab = ref<ImageTab>('stock')
</script>
