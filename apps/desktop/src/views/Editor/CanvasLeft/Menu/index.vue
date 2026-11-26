<template>
  <!--
    The open rail tab's panel, sliding out from under the rail over the edge
    of the canvas. A slim tab on its edge folds it away; once folded it
    stays on the rail's edge to bring the panel back.
  -->
  <div>
    <div
      class="slide-sync absolute w-[300px] top-10 bottom-0 z-[1] transition-[left]"
      :class="poolShow ? 'left-[50px]' : 'left-[-251px] cursor-default'"
    >
      <component
        :is="currentComponent"
        class="h-full w-[300px] border-r border-prop-divider bg-prop-panel text-[11px] text-prop-value"
      ></component>
    </div>

    <!--
      Outside the sliding panel, so the rail doesn't cover it once folded. It
      travels with the panel's edge: flush against it while open (the panel
      ends at 50 + 300), against the rail once folded.
    -->
    <div
      v-show="currentComponent"
      class="slide-sync absolute top-[calc(50%+20px)] z-20 -translate-y-1/2 transition-[left]"
      :class="poolShow ? 'left-[350px]' : 'left-[50px]'"
    >
      <PanelToggle name="panel" :open="poolShow" @toggle="leftToggle" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useMainStore } from '@/store'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import PanelToggle from '../../PanelToggle.vue'
import EditorSection from './components/EditorSection.vue'
import TemplateSection from './components/TemplateSection.vue'
import MaterialSection from './components/MaterialSection.vue'
import TextboxSection from './components/TextboxSection.vue'
import ImageSection from './components/ImageSection.vue'
import LayerSection from './components/LayerSection.vue'
import CodeSection from './components/CodeSection.vue'
import PagesSection from './components/PagesSection.vue'
import UploadsSection from './components/UploadsSection.vue'
import AdminSection from './components/AdminSection.vue'
import TableSection from './components/TableSection.vue'

const mainStore = useMainStore()
const { poolType, poolShow } = storeToRefs(mainStore)

const leftMap: Record<string, any> = {
  'editor': EditorSection,
  'template': TemplateSection,
  'material': MaterialSection,
  'text': TextboxSection,
  'image': ImageSection,
  'illustration': ImageSection,
  'code': CodeSection,
  'layer': LayerSection,
  'pages': PagesSection,
  'uploads': UploadsSection,
  'admin': AdminSection,
  'table': TableSection,
}
const currentComponent = computed(() => {
  return leftMap[poolType.value] || null
})

const leftToggle = () => {
  poolShow.value = !poolShow.value
}
</script>
