<template>
  <!-- A color blended over the image (a BlendColor filter) -->
  <PanelSection title="Color overlay">
    <template #actions>
      <PropIconButton v-if="!enabled" label="Add color overlay" @click="addMask"><Plus /></PropIconButton>
      <PropIconButton v-else label="Remove color overlay" @click="removeMask"><Minus /></PropIconButton>
    </template>

    <template v-if="enabled">
      <PropRow label="Color">
        <PropColor label="Overlay color" :model-value="maskColor" @update:model-value="updateMaskColor" />
        <PropNumber
          class="w-[58px] flex-none"
          :icon="OpacityIcon"
          title="Overlay strength"
          suffix="%"
          :min="0"
          :max="100"
          :precision="0"
          :model-value="Math.round(maskAlpha * 100)"
          @update:model-value="(value) => { maskAlpha = value / 100; changeImageFilter() }"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow label="Mode">
        <PropSelect
          aria-label="Overlay mode"
          :model-value="maskMode"
          :options="MODE_OPTIONS"
          @update:model-value="(value) => { maskMode = String(value); changeImageFilter() }"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </template>
  </PanelSection>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useMainStore } from "@/store";
import { filters, Image } from "fabric";
import useCanvas from "@/views/Canvas/useCanvas";
import { PanelSection, PropRow, PropNumber, PropColor, PropSelect, PropIconButton, OpacityIcon } from '@/components/PropertyPanel'
import { Minus, Plus } from 'lucide-vue-next';

const MODE_OPTIONS = [
  'add', 'difference', 'subtract', 'multiply', 'screen', 'lighten', 'darken', 'overlay', 'exclusion', 'tint',
].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }));

const BlendColorFilter = "BlendColor";
const maskColor = ref("#000000");
const maskMode = ref('add')
const maskAlpha = ref(0.3);
const enabled = ref(false);
const [canvas] = useCanvas();
const { canvasObject } = storeToRefs(useMainStore());

const handleElement = computed(() => canvasObject.value as Image);

const findFilter = () =>
  (handleElement.value?.filters ?? []).find((obj) => obj?.type === BlendColorFilter) as filters.BlendColor | undefined;

watch(handleElement, () => {
  const blendColorFilter = findFilter();
  enabled.value = !!blendColorFilter;
  if (blendColorFilter) {
    maskColor.value = blendColorFilter.color;
    maskAlpha.value = blendColorFilter.alpha;
    maskMode.value = blendColorFilter.mode;
  }
}, { immediate: true });

const updateMaskColor = (color: string) => {
  maskColor.value = color;
  changeImageFilter();
};

const changeImageFilter = () => {
  if (!handleElement.value?.filters) return;
  const blendFilter = new filters.BlendColor({
    color: maskColor.value,
    mode: maskMode.value as any,
    alpha: maskAlpha.value,
  });
  handleElement.value.filters = handleElement.value.filters.filter((obj) => obj?.type !== BlendColorFilter);
  handleElement.value.filters.push(blendFilter as any);
  handleElement.value.applyFilters();
  canvas.renderAll();
};

const addMask = () => {
  enabled.value = true;
  changeImageFilter();
};

const removeMask = () => {
  if (!handleElement.value?.filters) return;
  enabled.value = false;
  handleElement.value.filters = handleElement.value.filters.filter((obj) => obj?.type !== BlendColorFilter);
  handleElement.value.applyFilters();
  canvas.renderAll();
};
</script>
