// First: fabric object defaults must be in place before anything creates objects
import "@/extension/fabricDefaults"
import { createApp } from "vue"
import { createPinia } from "pinia"
import App from "./App.vue"
import router from './router'; 

import "@/extension/index"
import 'katex/dist/katex.min.css'
import "@/assets/style/global.scss"
import "@/assets/style/fonts.scss"
import "@fontsource-variable/inter"
import "@/assets/style/tailwindcss.scss"

import Icon from "@/plugins/icon"
import Component from "@/plugins/component"
import Directive from "@/plugins/directive"

import { desktopWindow } from "@/platform/window"
import { logUncaughtErrors } from "@/platform/log"
import { hideOpeningFocusRing } from "@/utils/quietAutoFocus"
import { loadProjects } from "@/utils/projectStorage"
import { moveLegacyUploads } from "@/utils/uploadStorage"

// Desktop builds write uncaught errors to the log file
logUncaughtErrors();
// No focus ring on the control a popup focuses as it opens
hideOpeningFocusRing();

const app = createApp(App);
app.use(router);
app.use(createPinia());
app.use(Icon);
app.use(Component);
app.use(Directive);

// Frees the localStorage space old uploads take; nothing waits for it
moveLegacyUploads();

// The pages read the project list synchronously, so it has to be there first.
// Never rejects: if the list can't be read, the Projects page says so.
loadProjects().then(() => {
  app.mount("#app");

  // Tauri starts the window hidden; show it once the first frame has painted.
  // No-op in the browser.
  requestAnimationFrame(() => {
    desktopWindow.show().catch((err) => console.warn('Could not show window:', err))
  })
});
