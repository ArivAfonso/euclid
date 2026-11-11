<template>
  <PanelSection v-if="handleElement" title="Stroke">
    <template #actions>
      <PropIconButton v-if="!enabled" label="Add stroke" @click="addOutline"><Plus /></PropIconButton>
      <PropIconButton v-else label="Remove stroke" @click="removeOutline"><Minus /></PropIconButton>
    </template>

    <template v-if="enabled">
      <PropRow label="Color">
        <PropColor label="Stroke color" alpha :model-value="outlineColor" @update:model-value="updateOutlineColor" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow label="Weight">
        <PropNumber
          :icon="StrokeWeightIcon"
          title="Stroke width"
          :min="0"
          :max="200"
          :model-value="outlineWidth"
          @update:model-value="changeOutlineWidth"
        />
        <PropSelect
          aria-label="Stroke style"
          :model-value="outlineStyle"
          :options="STYLE_OPTIONS"
          @update:model-value="(value) => { outlineStyle = Number(value); changeOutlineStyle() }"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow v-if="outlineStyle === 1" label="Dash">
        <PropNumber
          :icon="Ellipsis"
          title="Dash length"
          :min="1"
          :max="100"
          :model-value="dashLength"
          @update:model-value="(value) => { dashLength = value; changeDashLength() }"
        />
        <span class="flex-1" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </template>
  </PanelSection>
</template>

<script lang="ts" setup>
import { ref, computed, watch } from "vue";
import { storeToRefs } from "pinia";
import { useMainStore } from "@/store";
import useCanvas from "@/views/Canvas/useCanvas";
import type { FabricObject } from "fabric";
import { PanelSection, PropRow, PropNumber, PropColor, PropSelect, PropIconButton, StrokeWeightIcon } from '@/components/PropertyPanel'
import { Ellipsis, Minus, Plus } from 'lucide-vue-next';

const STYLE_OPTIONS = [
  { label: 'Solid', value: 0 },
  { label: 'Dashed', value: 1 },
]

const [canvas] = useCanvas();
const { canvasObject } = storeToRefs(useMainStore());
// Typed as the fabric object: these controls only set plain fabric properties
const handleElement = computed(() => canvasObject.value as unknown as FabricObject | undefined);

const enabled = ref(false);
const outlineStyle = ref(0);
const dashLength = ref<number>(6);
const outlineColor = ref("#555555");
const outlineWidth = ref(1);

watch(handleElement, (element) => {
  enabled.value = !!element?.stroke;
  outlineColor.value = typeof element?.stroke === "string" && element.stroke ? element.stroke : "#555555";
  outlineWidth.value = element?.strokeWidth ?? 1;
  const dash = element?.strokeDashArray;
  outlineStyle.value = dash && dash.length ? 1 : 0;
  dashLength.value = (dash?.[0] as number) || 6;
}, { immediate: true });

const changeOutlineStyle = () => {
  if (!handleElement.value) return;
  handleElement.value.strokeDashArray = outlineStyle.value === 1 ? [dashLength.value, dashLength.value] : null;
  handleElement.value.set({ dirty: true });
  canvas.renderAll();
};

const changeDashLength = () => {
  if (!handleElement.value || outlineStyle.value !== 1) return;
  handleElement.value.strokeDashArray = [dashLength.value, dashLength.value];
  handleElement.value.set({ dirty: true });
  canvas.renderAll();
};

const changeOutlineWidth = (value: number) => {
  if (!handleElement.value) return;
  outlineWidth.value = value;
  handleElement.value.set({ strokeWidth: value, dirty: true });
  canvas.renderAll();
};

const updateOutlineColor = (color: string) => {
  if (!handleElement.value) return;
  outlineColor.value = color;
  handleElement.value.set({ stroke: color, dirty: true });
  canvas.renderAll();
};

const addOutline = () => {
  if (!handleElement.value) return;
  enabled.value = true;
  handleElement.value.set({ stroke: outlineColor.value, strokeWidth: outlineWidth.value || 1, dirty: true });
  changeOutlineStyle();
};

const removeOutline = () => {
  if (!handleElement.value) return;
  enabled.value = false;
  handleElement.value.set({ stroke: "", strokeDashArray: null, dirty: true });
  canvas.renderAll();
};
</script>
