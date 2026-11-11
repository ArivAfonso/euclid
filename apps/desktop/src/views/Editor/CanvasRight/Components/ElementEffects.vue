<template>
  <!-- A header-only section: opens the special effects panel -->
  <PanelSection title="Special effects">
    <template #actions>
      <PropIconButton label="Open special effects" @click="changeElementEffect"><ChevronRight /></PropIconButton>
    </template>
  </PanelSection>
</template>

<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import { RightStates } from "@/types/elements";
import { PanelSection, PropIconButton } from '@/components/PropertyPanel'
import { ChevronRight } from 'lucide-vue-next'

const { rightState } = storeToRefs(useMainStore())

const changeElementEffect = () => {
  rightState.value = RightStates.ELEMENT_EFFECT
}
</script>
