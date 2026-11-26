import { createRouter, createWebHistory, createWebHashHistory, RouteRecordRaw } from "vue-router";
import { isDesktop } from "@/platform/env";

type RouteRecordRaw = typeof RouteRecordRaw
// Static routes
export const constantRoutes: RouteRecordRaw[] = [
  {
    path: "/home",
    component: () => import("@/views/Home/index.vue"),
    meta: {
      hidden: true,
      title: 'Euclid'
    },
  },
  {
    path: "/projects",
    component: () => import("@/views/Projects/index.vue"),
    meta: {
      hidden: true,
      title: 'Euclid'
    },
  },
  {
    path: "/",
    redirect: "/projects",
  },
  {
    path: "/editor",
    name: "editor",
    component: () => import("@/views/Editor/index.vue"),
    meta: {
      title: 'Euclid'
    },
  },
  {
    path: "/404",
    component: () => import("@/views/Error/404.vue"),
    meta: { hidden: true },
  },
];

/**
 * Create router
 * The desktop app MUST use hash history. Tauri serves the bundled app from a
 * custom origin with no server-side history fallback, so a reload on /editor
 * would 404. Detection is at runtime because Vite's MODE is 'production' in
 * both the packaged app and the web build.
 */
const router = createRouter({
  history: isDesktop ? createWebHashHistory() : createWebHistory(),
  routes: constantRoutes,
  // Restore scroll position on refresh
  scrollBehavior: () => ({ left: 0, top: 0 }),
});

router.beforeResolve((to: any, from: any, next: any) => {
  window.document.title = to.meta.title
  next()
})

/**
 * Reset router
 */
export const resetRouter = () => {
  router.replace({ path: "/" });
}

export default router;
