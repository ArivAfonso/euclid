<template>
  <div class="shape-style-panel">
    <ElementPosition/>
    <ElementOpacity />
    <ElementFill />
    <ElementStroke />
    <ElementShadow :hasShadow="false" />
  </div>
</template>

<script lang="ts" setup>
import ElementPosition from '../Components/ElementPosition.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementStroke from '../Components/ElementStroke.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ElementFill from '../Backgrounds/ElementFill.vue'
</script>

<style lang="scss" scoped>
.shape-style-panel {
  user-select: none;
}
</style>
