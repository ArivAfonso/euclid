<p align="center">
  <img src="apps/desktop/public/icon.png" alt="Euclid Logo" width="120" />
</p>

<h1 align="center">Euclid</h1>

<p align="center">
  <em>A modern, cross-platform <strong>design &amp; editing desktop application</strong> built with Tauri, Vue 3, and fabric.js.</em>
</p>

<p align="center">
  <a href="https://github.com/ArivAfonso/euclid"><img src="https://img.shields.io/github/stars/ArivAfonso/euclid?style=flat&logo=github&color=181717" alt="GitHub stars" /></a>
  <a href="https://github.com/ArivAfonso/euclid/blob/main/LICENSE"><img src="https://img.shields.io/github/license/ArivAfonso/euclid?style=flat&color=green" alt="License" /></a>
  <br />
  <img src="https://img.shields.io/badge/version-0.2.0-181717?style=flat&logo=github&logoColor=white" alt="Version 0.2.0" />
  <img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/Vue-3-42B883?style=flat&logo=vuedotjs&logoColor=white" alt="Vue 3" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/fabric.js-333333?style=flat&logo=fabricdotjs&logoColor=white" alt="fabric.js" />
  <img src="https://img.shields.io/badge/Cloudflare%20Workers-F38020?style=flat&logo=cloudflare&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Turborepo-EF4444?style=flat&logo=turborepo&logoColor=white" alt="Turborepo" />
</p>

Euclid is a full-featured visual editor for posters, social posts, documents and slides. Start from a library of built-in templates, edit everything on a canvas, and export to image, PDF, PowerPoint and more — all in a fast, native desktop shell. It ships as a **monorepo** containing the desktop app (Tauri 2) and a serverless API (Cloudflare Workers) that powers stock-image, icon and font search.

---

## ✨ Features

- 🖼️ **Template library** — 39 ready-made templates (posters, social posts, book covers, invitations, menus, and more) with live previews.
- 🗂️ **Projects workspace** — create, search, organize into folders, bulk-import, and reopen your designs in a grid or list view. Projects autosave locally.
- 🎨 **Canvas editor** — powered by **fabric.js**: selection and multi-select, layers panel, alignment tools, rulers, guides and grid with snapping, distance guides, hover borders, and touch support.
- 🔤 **Text** — a rich text box with links, arc, curved, vertical and hollow text, warp effects, and a font picker with previews, favorites, custom fonts and system fonts.
- 🧩 **Shapes and paths** — rectangles, ellipses, polygons, lines with arrowheads, editable polylines and Bézier curves, and reference lines.
- 🌈 **Fills** — solid colors plus linear, radial and conic gradients you adjust right on the canvas.
- 📊 **Charts and tables** — 22 chart types (bar, line, combo, pie, scatter, bubble, radar, funnel, treemap, heatmap, waterfall, histogram, box plot, candlestick, dumbbell, bullet, gauge, pictogram, Sankey, chord, sunburst and parallel coordinates) built in a data grid you can paste into, plus styled tables.
- 🧮 **Math, QR codes and barcodes** — LaTeX formulas (KaTeX), custom-styled QR codes, and barcodes.
- 📷 **Images** — crop to a free shape or a shape mask, image effects (shadow, stroke, masks), animated GIFs, and warp.
- 🔍 **Stock search** — CC0 images (Unsplash, Pixabay, Flickr) and Iconify icons through the bundled Cloudflare Workers API.
- 🌗 **Dark / light mode** — follows your OS theme or your own choice.
- 📤 **Export** — PNG, JPG, WebP, TIFF, SVG, PDF (searchable text, clickable links, print mode with bleed and crop marks), editable PowerPoint, and JSON. Also a print dialog and a presentation mode.
- 🔄 **Auto-updates** — background update checks with in-app download and restart prompts (Tauri updater + signed GitHub releases).
- 🖥️ **Cross-platform** — Windows (NSIS), macOS (DMG), and Linux (AppImage) installers.

---

## 📸 Screenshots

### Projects

<p align="center">
  <img src="docs/projects.png" alt="Euclid Projects page showing saved designs as thumbnails" width="720" />
</p>

### Canvas Editor

Select anything to get a floating toolbar on the canvas and a full property panel on the right.

<p align="center">
  <img src="docs/editor.png" alt="Euclid editor with a text layer selected, showing the floating toolbar and the typography properties" width="720" />
</p>

### Templates

<p align="center">
  <img src="docs/templates.png" alt="Euclid template gallery open beside a design" width="720" />
</p>

### Light Mode

<p align="center">
  <img src="docs/editor-light.png" alt="Euclid editor in light mode with an image selected, showing crop, effects and warp options" width="720" />
</p>

---

## 🧱 Tech Stack

| Layer      | Technology                                                                 |
| ---------- | -------------------------------------------------------------------------- |
| Desktop    | Tauri 2 (Rust), WebView2 / WebKit, tauri-plugin-updater                    |
| Frontend   | Vue 3, TypeScript, Vue Router, Pinia, Vite                                 |
| Canvas     | fabric.js 7, Apache ECharts (charts), KaTeX (math)                         |
| Styling    | Tailwind CSS, SCSS, shadcn-style components on reka-ui                     |
| Backend    | Cloudflare Workers, Hono, chanfana, zod                                    |
| Tooling    | Turborepo, npm workspaces                                                  |
| Testing    | Vitest, Vue Test Utils, Playwright (Chromium, WebKit, Tauri)               |

Unit tests run with `npm run test`; the browser suite with `npm run test:e2e` (and `test:e2e:webkit`); the desktop smoke test, which builds the app and drives it over WebView2's DevTools port, with `npm run test:e2e:tauri` (Windows).

---

## 🚀 Getting Started (Development)

### Prerequisites

- **Node.js** `22.22+`, `24.15+` or `26+` (the repo pins `26.13.1` via Volta)
- **npm** `>= 10`
- **Git**
- **Rust** (stable, via [rustup](https://rustup.rs)) for the desktop app
- Platform tools for Tauri: on **Windows**, Visual Studio Build Tools with C++ and the WebView2 runtime (preinstalled on Windows 11); on **Linux**, `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`; on **macOS**, the Xcode command line tools

### 1. Install dependencies

```bash
git clone https://github.com/ArivAfonso/euclid.git
cd euclid
npm install
```

### 2. Configure the API (optional)

The desktop app talks to the Cloudflare Workers API (`apps/server`) for stock image and icon search. In development it uses a local `wrangler dev` on `http://localhost:8787` unless you point it at a deployed worker:

```bash
cd apps/desktop
cp .env.example .env   # on Windows: copy .env.example .env
```

```env
VITE_CF_WORKERS_API=https://euclid-api.example.com
```

Release builds have no fallback: set `VITE_CF_WORKERS_API` to the worker's `https://` URL, or stock search is unavailable. The release workflow fails without it.

### 3. Run in development

From the repo root:

```bash
# Desktop app only
npm run dev:desktop

# Desktop app + local API server
npm run dev:with-server

# Everything (all workspaces)
npm run dev
```

The Tauri window opens once the Rust side has compiled (the first build takes a few minutes). The renderer dev server runs on port `5174`; `npm run dev:web` (in `apps/desktop`) runs the editor in a browser instead.

---

## 🏗️ Building the App

### Desktop installers

```bash
# The installer for the platform you're on
npm run build:desktop

# A release build with updater signatures (needs TAURI_SIGNING_PRIVATE_KEY)
cd apps/desktop
npm run build:release
```

Installers are written to `apps/desktop/src-tauri/target/release/bundle/` (`nsis/` on Windows, `dmg/` on macOS, `appimage/` on Linux). Tauri builds for the platform it runs on; the **Release desktop app** workflow builds all three.

### Web build (renderer only)

```bash
cd apps/desktop
npm run build:web
```

### Server (Cloudflare Workers)

```bash
cd apps/server
npm run dev       # local dev (wrangler)
npm run deploy    # deploy to Cloudflare
```

See [`apps/server/README.md`](apps/server/README.md) for the API keys, the rate limit and caching, and deploying it on a custom domain.

---

## ⚠️ Installing the App (Unsigned Build)

> **Important:** The current build is **NOT code-signed**. This means Windows will show security warnings during installation and on first launch. This is expected and safe for a build you compiled yourself or downloaded from a trusted source. The steps below walk you through it precisely.

### Windows (NSIS installer)

1. **Locate the installer** — after a successful build, find the `.exe` installer in:
   ```
   apps/desktop/src-tauri/target/release/bundle/nsis/Euclid_<version>_x64-setup.exe
   ```

2. **Run the installer** — double-click the `.exe`. Because the app is unsigned, **Windows SmartScreen** will likely appear:

   > **Windows protected your PC**
   > *Microsoft Defender SmartScreen prevented an unrecognized app from starting.*

   - Click **More info** (a link in the dialog).
   - Click **Run anyway**.

3. **User Account Control (UAC) prompt** — the app installs for all users (`installMode: perMachine`), so the installer asks for administrator rights. Click **Yes** when prompted.

4. **Follow the installer wizard**:
   - Accept the licence and choose the **installation directory**.
   - Click **Install** and wait for it to finish. The installer adds a Start Menu shortcut; tick the box on the last page for a Desktop shortcut.
   - Leave **Run Euclid** ticked to open the app.

   If the WebView2 runtime is missing (some Windows 10 machines), the installer adds it.

5. **First launch** — if Windows shows another SmartScreen prompt when you first open Euclid, click **More info → Run anyway** again. This only happens because the executable isn't signed.

### macOS (DMG)

1. Open the `.dmg` from `apps/desktop/src-tauri/target/release/bundle/dmg/`.
2. Drag the **Euclid** app into the **Applications** folder.
3. On first launch, macOS Gatekeeper will block the unsigned app:
   - **Right-click** the app in Finder → select **Open**.
   - Click **Open** in the confirmation dialog.
   - (Alternatively: **System Settings → Privacy & Security → Open Anyway**.)

### Linux (AppImage)

1. Make the AppImage executable:
   ```bash
   chmod +x Euclid_<version>_amd64.AppImage
   ```
2. Run it:
   ```bash
   ./Euclid_<version>_amd64.AppImage
   ```
3. If your distro blocks it, mark it trusted in your file manager.

---

## 🔄 Auto-Updates

Euclid uses the **Tauri updater** with `latest.json` from the newest GitHub release:

- A few seconds after launch the app quietly checks for a new release.
- If an update is found, a toast appears: *"Euclid vX.Y.Z is available — Download"*.
- Click **Download** to see progress, then **Restart Now** to install and relaunch. The open project is saved first.

Updates are signed with the project's updater key and refused if the signature doesn't match. On Windows, installing an update shows the UAC prompt described above (choose **Yes**); SmartScreen doesn't step in, because the app downloads the installer itself.

---

## 🧪 Useful Scripts

| Command                    | Description                                              |
| -------------------------- | -------------------------------------------------------- |
| `npm run dev`              | Run all workspaces in dev mode                           |
| `npm run dev:desktop`      | Run the desktop app only                                 |
| `npm run dev:server`       | Run the API server only                                  |
| `npm run dev:with-server`  | Run the desktop app and the API server together          |
| `npm run build`            | Build all workspaces                                     |
| `npm run build:desktop`    | Build the desktop app + installer                        |
| `npm run test`             | Run the unit and component tests (Vitest)                |
| `npm run test:e2e`         | Run the browser end-to-end tests (Playwright, Chromium)  |
| `npm run test:e2e:webkit`  | Run the same tests in WebKit                             |

------------------------ | -------------------------------------------- |
| `npm run dev`            | Run all workspaces in dev mode               |
| `npm run dev:desktop`    | Run the desktop app only                     |
| `npm run dev:server`     | Run the API server only                      |
| `npm run build`          | Build all workspaces                         |
| `npm run build:desktop`  | Build the desktop app + installer            |
| `npm run lint`           | Lint all workspaces                          |
| `npm run type-check`     | Type-check all workspaces                    |
| `npm run clean`          | Clean build artifacts                        |

---

## 📄 License

This project is licensed under the terms included in `apps/desktop/build/license.txt`.

---

*Built with ❤️ using Tauri, Vue 3, and fabric.js.*
