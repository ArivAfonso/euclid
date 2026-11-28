import type { ConfigEnv, UserConfigExport } from "vite";
import path from "path";
import autoprefixer from 'autoprefixer';
import AutoImport from 'unplugin-auto-import/vite';
import tailwindcss from  'tailwindcss';
import { include, exclude } from './build/optimize';
import { createVitePlugins } from './build/plugins';

export default ({ command, mode }: ConfigEnv): UserConfigExport => {
  // The Tauri CLI sets TAURI_ENV_* for its beforeDevCommand/beforeBuildCommand
  const tauriPlatform = process.env.TAURI_ENV_PLATFORM;
  const isTauri = !!tauriPlatform;
  const tauriDebug = !!process.env.TAURI_ENV_DEBUG;

  return {
    base: "./", // publicPath
    // Keep Rust compiler output visible above Vite's in `tauri dev`
    clearScreen: !isTauri,
    define: {
      '__VUE_PROD_DEVTOOLS__': 'true'
    },
    server: {
      host: '0.0.0.0',
      port: 5174,
      // tauri.conf.json devUrl is pinned to 5174; fail loudly instead of moving
      strictPort: isTauri,
      watch: {
        // Cargo writes thousands of files under src-tauri/target
        ignored: ['**/src-tauri/**'],
      },
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8787',
          changeOrigin: true,
          rewrite: (path) => path.replace(new RegExp('^'), ''),
        },
        '/static': {
          
          target: 'http://127.0.0.1:8789',
          changeOrigin: true,
          rewrite: (path) => path.replace(new RegExp('^'), ''),
        },
      },
    },
    plugins: createVitePlugins(mode, { desktop: isTauri }),
    optimizeDeps: { include, exclude },
    css: {
      postcss: {
        plugins: [
          tailwindcss,
          autoprefixer({
            overrideBrowserslist: [
                'Android 4.1',
                'iOS 7.1',
                'Chrome > 31',
                'ff > 31',
                'ie >= 8',
                '> 1%',
                'last 2 versions',
                'not dead',
                'not ie 11',
                //'last 2 versions',
            ],
            grid: true,
          }),
        ]
      },
      preprocessorOptions: {
        scss: {
          additionalData: `@use "@/assets/style/variable.scss" as *;@use "@/assets/style/mixin.scss" as *;`,
        },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "src"),
      },
      extensions: [".js", ".ts", ".jsx", ".tsx", ".vue", ".json"],
    },
    build: {
      // Desktop: WebView2 is evergreen Chromium; macOS/Linux use WebKit
      // (Tauri's recommended floors). The web build keeps its old target.
      target: isTauri ? (tauriPlatform === 'windows' ? 'chrome105' : 'safari13') : "es2015",
      outDir: path.resolve(import.meta.dirname, "dist"),
      minify: "terser",
      terserOptions: {
        compress: {
          // Keep console/debugger for production debugging
          drop_console: false,
          drop_debugger: false,
        },
      },
      // 关闭文件计算
      reportCompressedSize: false,
      // Enable sourcemaps for production debugging (desktop: debug builds only,
      // since the bundle is embedded in the executable)
      sourcemap: isTauri ? tauriDebug : true,
      rolldownOptions: {
        output: {
          // Large libraries get their own chunks
          codeSplitting: {
            groups: [
              { name: 'vue', test: /[\\/]node_modules[\\/]@?vue[\\/]/ },
              { name: 'fabric', test: /[\\/]node_modules[\\/]fabric[\\/]/ },
              { name: 'lodash-es', test: /[\\/]node_modules[\\/]lodash-es[\\/]/ },
              { name: 'opentype.js', test: /[\\/]node_modules[\\/]opentype\.js[\\/]/ },
              { name: 'clipper-lib', test: /[\\/]node_modules[\\/]clipper-lib[\\/]/ },
            ],
          },
        }
      }
    },
  };
};
