<template>
  <div
    class="relative cursor-pointer overflow-hidden rounded-[5px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    :class="isActive ? 'ring-2 ring-prop-value/70' : 'ring-1 ring-inset ring-black/10 hover:opacity-90 dark:ring-white/10'"
    role="button"
    tabindex="0"
    :aria-pressed="isActive"
    :title="effect.name"
    @click="$emit('toggle')"
    @keydown.enter.prevent="$emit('toggle')"
    @keydown.space.prevent="$emit('toggle')"
  >
    <!-- Effect Preview -->
    <div class="relative h-12 overflow-hidden">
      <img
        v-if="effect.preview"
        :src="effect.preview"
        alt=""
        class="absolute inset-0 h-full w-full object-cover"
        loading="lazy"
        draggable="false"
      />
      <div
        v-else
        class="absolute inset-0 flex items-center justify-center bg-prop-box"
        :class="isActive ? 'text-prop-value' : 'text-prop-icon'"
      >
        <component :is="getIconComponent(effect.icon)" class="h-4 w-4" />
      </div>
      <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"></div>
      <div class="absolute inset-x-0 bottom-0 px-1 pb-0.5">
        <span class="block truncate text-[9px] font-semibold text-white drop-shadow-sm">{{ effect.name }}</span>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type { ImageEffectConfig } from '@/types/imageEffects'
import { icons } from '@/plugins/icon'

defineProps<{
  effect: ImageEffectConfig
  isActive: boolean
}>()

defineEmits<{
  toggle: []
}>()

// Map effect icon names to available Lucide icons
const iconMap: Record<string, any> = {
  IconGridFour: icons.IconAllApplication,
  IconRadar: icons.IconAllApplication,
  IconCut: icons.IconTailoring,
  IconDroplet: icons.IconEffects,
  IconBorderStyle: icons.IconSquare,
  IconDotGrid: icons.IconAllApplication,
  IconColorFilter: icons.IconColorFilter,
  IconTv: icons.IconVideoTwo,
  IconBlendted: icons.IconRound,
  IconFlipHorizontal: icons.IconFlipHorizontally,
  IconCircle: icons.IconRound,
  IconPalette: icons.IconColorFilter,
  IconColorSwatch: icons.IconPlatte,
  IconAdjustmentsHorizontal: icons.IconMore,
}

const getIconComponent = (iconName: string) => {
  return iconMap[iconName] || icons.IconEffects
}
</script>

<style scoped>
</style>
