import { defineConfig } from "vite";

export default defineConfig({
    // Relative URLs, so the build works at a domain root or under a subpath
    // such as GitHub Pages' /euclid/
    base: "./",
    // 5174 is the desktop renderer, pinned by tauri.conf.json
    server: { port: 5180 },
});
