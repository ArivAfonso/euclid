import { PluginOption } from 'vite'
import { visualizer } from "rollup-plugin-visualizer";
import AutoImport from 'unplugin-auto-import/vite';
import Components from 'unplugin-vue-components/vite';
import vue from "@vitejs/plugin-vue";
import path from "path";

export const createVitePlugins = (
  mode: string,
  options: { desktop?: boolean } = {},
): (PluginOption | PluginOption[])[] => {
  // Desktop bundles are embedded in the app: no bundle report popping open a
  // browser on every build.
  const web = !options.desktop
  return [
    vue(),
    web && visualizer({ open: true }),
    AutoImport({
      imports: ['vue'],
      dts: path.resolve(import.meta.dirname, "../src/types/auto-imports.d.ts"),
    }),
    Components({
      dts: path.resolve(import.meta.dirname, "../src/types/components.d.ts"),
    }),
  ]
}
