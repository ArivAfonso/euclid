<template>
  <!--
    The left sidebar: the tool rail and, sliding out beside it, the open tab's
    panel. The panel is drawn like the right sidebar (Inter at 11px, the
    --prop-* tones, see components/PropertyPanel) and its title hints use the
    editor's sidebar tooltip (data-tip-scope). The rail keeps its original look.
  -->
  <div data-tip-scope class="sidebar-panel prop-panel relative flex h-full">
    <Label class="w-[50px] h-full z-10 bg-white dark:bg-[hsl(0,0%,9%)]" />
    <Menu class="h-full" />
  </div>
</template>

<script lang="ts" setup>
import Label from "./Label/index.vue";
import Menu from "./Menu/index.vue";
</script>
