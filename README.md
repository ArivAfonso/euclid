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
  <img src="https://img.shields.io/badge/version-0.1.0-181717?style=flat&logo=github&logoColor=white" alt="Version 0.1.0" />
  <img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/Vue-3-42B883?style=flat&logo=vuedotjs&logoColor=white" alt="Vue 3" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/fabric.js-333333?style=flat&logo=fabricdotjs&logoColor=white" alt="fabric.js" />
  <img src="https://img.shields.io/badge/Cloudflare%20Workers-F38020?style=flat&logo=cloudflare&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Turborepo-EF4444?style=flat&logo=turborepo&logoColor=white" alt="Turborepo" />
</p>

Euclid is a full-featured visual editor that lets you create designs from a rich library of built-in templates, manipulate them on a canvas, and export your work — all in a fast, native desktop shell. It ships as a **monorepo** containing a desktop app (Tauri) and a serverless API (Cloudflare Workers) that powers stock-image and font search.

---

## ✨ Features

- 🖼️ **Template library** — dozens of ready-made templates (weddings, business cards, food, fashion, books, and more) with live previews.
- 🎨 **Canvas editor** — full design editing powered by **fabric.js** with selection, guides, rulers, distance guides, hover borders, history (undo/redo), and touch support.
- 🧩 **Projects workspace** — create, organize, and reopen your designs.
- 🔍 **Stock image & font search** — search CC0 images (Unsplash, Pixabay, Flickr) and Google Fonts via the bundled Cloudflare Workers API.
- 🌗 **Dark / light mode** — automatic OS theme detection with a polished UI (Tailwind CSS + shadcn-style components).
- 🔄 **Auto-updates** — background update checks with in-app download & restart prompts (via the Tauri updater + signed GitHub releases).
- 📤 **Export** — PNG, JPG, WebP, TIFF, SVG, PDF (searchable text, clickable links, print mode with bleed and crop marks), editable PowerPoint, and JSON.
- 🖥️ **Cross-platform** — Windows (NSIS), macOS (DMG), and Linux (AppImage) installers.

---

## 📸 Screenshots

### Projects

<!-- Add screenshot: apps/desktop/public/img/previews/home.png -->
<p align="center">
  <img src="docs/projects.png" alt="Euclid Projects" width="720" />
</p>

### Canvas Editor

<!-- Add screenshot: apps/desktop/public/img/previews/editor.png -->
<p align="center">
  <img src="docs/editor.png" alt="Euclid Editor" width="720" />
</p>

### Workspace Controls

<!-- Add screenshot: apps/desktop/public/img/previews/projects.png -->
<p align="center">
  <img src="docs/controls.png" alt="Euclid Workplace Controls" width="720" />
</p>

---

## 🧱 Tech Stack

| Layer      | Technology                                                        |
| ---------- | ----------------------------------------------------------------- |
| Desktop    | Tauri 2 (Rust), WebView2 / WebKit, tauri-plugin-updater           |
| Frontend   | Vue 3, TypeScript, Vue Router, Pinia                              |
| Canvas     | fabric.js                                                         |
| Styling    | Tailwind CSS, SCSS, shadcn-style Vue components                   |
| Backend    | Cloudflare Workers, Hono, chanfana, zod                           |
| Tooling    | Turborepo, npm workspaces, ESLint                                 |
| Testing    | Vitest, Vue Test Utils, Playwright (Chromium, WebKit, Tauri)      |

Unit tests run with `npm run test`; the browser suite with `npm run test:e2e` (and `test:e2e:webkit`); the desktop smoke test, which builds the app and drives it over WebView2's DevTools port, with `npm run test:e2e:tauri` (Windows).


---

## 🚀 Getting Started (Development)

### Prerequisites

- **Node.js** `>= 18.0.0` (the repo pins `18.19.0` via Volta)
- **npm** `>= 8.0.0`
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

The desktop app talks to the Cloudflare Workers API for stock images and fonts. Copy the example env file and point it at your deployed worker (or use the local dev server):

```bash
cd apps/desktop
copy .env.example .env
```

```env
VITE_CF_WORKERS_API=https://stock-image-api.your-domain.workers.dev
# VITE_CF_WORKERS_API=http://localhost:8787   # for local dev
```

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

| Command                  | Description                                  |
| ------------------------ | -------------------------------------------- |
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
