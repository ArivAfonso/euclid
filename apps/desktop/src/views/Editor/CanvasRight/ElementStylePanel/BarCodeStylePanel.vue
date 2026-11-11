<template>
  <div class="barcode-style-panel">
    <ElementPosition />

    <PanelSection title="Barcode">
      <PropRow label="Value">
        <input
          v-model="handleElement.codeContent"
          :class="TEXT_INPUT_CLASS"
          placeholder="Value"
          aria-label="Barcode value"
          @change="generateBarCode"
          @keydown.stop
        />
      </PropRow>
      <PropRow label="Format">
        <PropSelect
          aria-label="Barcode format"
          :model-value="handleElement.codeOption.format"
          :options="BarCodeStyleLibs.map((item) => ({ label: item.name, value: item.name }))"
          @update:model-value="(value) => { handleElement.codeOption.format = String(value); generateBarCode() }"
        />
      </PropRow>
      <PropRow label="Bars">
        <PropNumber
          prefix="W"
          title="Bar width"
          :min="1"
          :max="10"
          :model-value="handleElement.codeOption.width"
          @commit="(value) => { handleElement.codeOption.width = value; generateBarCode() }"
        />
        <PropNumber
          prefix="H"
          title="Bar height"
          :min="10"
          :max="500"
          :model-value="handleElement.codeOption.height"
          @commit="(value) => { handleElement.codeOption.height = value; generateBarCode() }"
        />
      </PropRow>
      <PropRow label="Bar color">
        <PropColor label="Bar color" :model-value="handleElement.codeOption.lineColor || '#000000'" @update:model-value="updateLineColor" />
      </PropRow>
      <PropRow label="Background">
        <PropColor label="Background color" :model-value="handleElement.codeOption.background || '#ffffff'" @update:model-value="updateBackgroundColor" />
      </PropRow>
    </PanelSection>

    <ElementOpacity />
    <ElementStroke />
    <ElementShadow :hasShadow="hasShadow" />
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import { useMainStore, useTemplatesStore } from "@/store";
import { BarCodeStyleLibs } from "@/configs/codeStyles";
import { BarCodeElement } from "@/types/canvas";
import JsBarCode from "jsbarcode";
import useCanvas from "@/views/Canvas/useCanvas";
import ElementPosition from "../Components/ElementPosition.vue";
import ElementStroke from "../Components/ElementStroke.vue";
import ElementShadow from "../Components/ElementShadow.vue";
import ElementOpacity from "../Components/ElementOpacity.vue";
import { PanelSection, PropRow, PropNumber, PropColor, PropSelect, TEXT_INPUT_CLASS } from "@/components/PropertyPanel";

const mainStore = useMainStore();
const templatesStore = useTemplatesStore();
const [canvas] = useCanvas();
const { canvasObject } = storeToRefs(mainStore);

const handleElement = computed(() => canvasObject.value as BarCodeElement);
const hasShadow = computed(() => (handleElement.value.shadow ? true : false));

// Update background color
const updateBackgroundColor = (color: string) => {
  handleElement.value.codeOption.background = color;
  generateBarCode();
};

// Update barcode line color
const updateLineColor = (color: string) => {
  handleElement.value.codeOption.lineColor = color;
  generateBarCode();
};

const generateBarCode = async () => {
  JsBarCode(
    "#barcode",
    handleElement.value.codeContent,
    handleElement.value.codeOption
  );
  const barcode = document.getElementById("barcode");
  if (!barcode) return;
  const src = `data:image/svg+xml;base64,` + btoa(new XMLSerializer().serializeToString(barcode));
  await handleElement.value.setSrc(src);
  templatesStore.modifedElement(handleElement.value, { src });
  canvas.renderAll();
};
</script>

<style lang="scss" scoped>
// Compact shadcn styling - minimal custom styles needed
</style>