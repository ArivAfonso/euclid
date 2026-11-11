<template>
  <div 
    class="fixed inset-0 z-[9998] bg-transparent"
    @contextmenu.prevent="removeContextmenu()"
    @mousedown="removeContextmenu()"
  ></div>

  <!-- w-max: measure the menu's natural width, not one squeezed by a click near the right edge -->
  <div
    ref="menuRef"
    class="fixed z-[9999] w-max select-none"
    :style="{
      left: menuPosition.left + 'px',
      top: menuPosition.top + 'px',
    }"
    @contextmenu.prevent
  >
    <MenuContent 
      :menus="menus"
      :handleClickMenuItem="handleClickMenuItem"
    />
  </div>
</template>

<script lang="ts" setup>
import { nextTick, onMounted, ref, PropType } from 'vue'
import { ContextMenu, Axis } from './types'

import MenuContent from './MenuContent.vue'

const props = defineProps({
  axis: {
    type: Object as PropType<Axis>,
    required: true,
  },
  el: {
    type: Object as PropType<HTMLElement>,
    required: true,
  },
  menus: {
    type: Array as PropType<ContextMenu[]>,
    required: true,
  },
  removeContextmenu: {
    type: Function,
    required: true,
  },
})

const menuRef = ref<HTMLElement>()

// Opens with its top-left corner on the cursor; flipped in onMounted once its real size is known
const menuPosition = ref({ left: props.axis.x, top: props.axis.y })

onMounted(async () => {
  // The directive renders into a detached container and attaches it right after,
  // so wait a tick to measure real layout. Still a microtask, so it lands before paint.
  await nextTick()
  const menu = menuRef.value
  if (!menu) return

  // Measured rather than estimated: per-item guesses drifted with menu length and
  // left the flipped menu floating above the cursor instead of ending at it.
  const { offsetWidth: width, offsetHeight: height } = menu
  const { x, y } = props.axis
  const fitsRight = x + width <= window.innerWidth
  const fitsBelow = y + height <= window.innerHeight

  // Flip so the menu's corner sits exactly on the click point, clamped to stay on screen
  menuPosition.value = {
    left: Math.max(0, fitsRight ? x : x - width),
    top: Math.max(0, fitsBelow ? y : y - height),
  }
})

const handleClickMenuItem = (item: ContextMenu) => {
  if (item.disable) return
  if (item.children && !item.handler) return
  if (item.handler) item.handler(props.el)
  props.removeContextmenu()
}
</script>
