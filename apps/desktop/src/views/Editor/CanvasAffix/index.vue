<template>
  <div class="w-full">
    <div data-onboarding="canvas-affix"
      class="slide-sync fixed bottom-[25px] z-50 transition-transform"
      :style="affixPosition"
    >
      <div class="flex items-center space-x-0.5 p-1 glass border rounded-lg shadow-md">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="sm"
                class="h-7 w-7 p-0"
                :class="{ 'bg-primary text-primary-foreground border-primary': showClip }"
                @click="toggleBleedLine"
              >
                <Crop class="w-3.5 h-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent class="text-xs px-2 py-1 leading-none whitespace-nowrap">
              <span>{{ showClip ? 'Hide Bloods Line' : 'Show Bloods Line' }}</span>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="sm"
                class="h-7 w-7 p-0"
                :class="{ 'bg-primary text-primary-foreground border-primary': isPanning }"
                @click="togglePan"
              >
                <Hand class="w-3.5 h-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent class="text-xs px-2 py-1 leading-none whitespace-nowrap">
              <span>Dragging Canvas</span>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="sm"
                class="h-7 w-7 p-0"
                :class="{ 'bg-primary text-primary-foreground border-primary': showSafe }"
                @click="toggleSafeLine"
              >
                <SquareDashed class="w-3.5 h-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent class="text-xs px-2 py-1 leading-none whitespace-nowrap">
              <span>{{ showSafe ? 'Show Safe Line' : 'Hide Safe Line' }}</span>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import useCanvasControls from '@/hooks/useCanvasControls'

// shadcn/ui components
import { Button } from '@/components/ui/button'
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from '@/components/ui/tooltip'

// Lucide icons
import {
  Crop,
  Hand,
  SquareDashed
} from 'lucide-vue-next'

const mainStore = useMainStore()
const { poolShow } = storeToRefs(mainStore)
const { showClip, showSafe, isPanning, toggleBleedLine, toggleSafeLine, togglePan } = useCanvasControls()

// Stays centered over the canvas as the left panel opens and closes, moving with
// the same timing as the panel (the .slide-sync class on the element above)
const affixPosition = computed(() => {
  const leftSidebarWidth = poolShow.value ? 350 : 50 // 50px label + 300px menu when open
  const rightSidebarWidth = 280

  return {
    left: '50%',
    transform: `translateX(calc(-50% + ${(leftSidebarWidth - rightSidebarWidth) / 2}px))`
  }
})

</script>

<style scoped>
/* Additional styling if needed */
</style>