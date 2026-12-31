# Manual desktop releases

This repository intentionally does **not** publish on pushes or every commit. Releases are started only from GitHub Actions:

1. Push this workflow to the default branch.
2. Open **Actions → Release desktop app → Run workflow**.
3. Enter a new semantic version, such as `0.2.0`.
4. Keep **draft** enabled if you want to review the release before publishing it.
5. Start the workflow. GitHub builds Windows, macOS, and Linux in parallel and uploads all installers to the release.
6. If the release was created as a draft, review its notes/assets on GitHub and click **Publish release** when ready.

Once a release is published (not a prerelease), `homepage-release.yml` commits its version to `VITE_RELEASE` in `apps/homepage/.env` and redeploys the homepage. Pull that commit before your next push. The workflow needs permission to push to the default branch, so a branch protection rule or ruleset there must let GitHub Actions through.

The workflow uses the repository-provided `GITHUB_TOKEN`; no personal access token is required. The GitHub repository must allow Actions to create releases, and the workflow permissions must remain set to `contents: write`. Published releases use tags in the form `v<version>`, for example `v0.2.0`.

## One-time setup

Under **Settings → Secrets and variables → Actions**:

| Name | Kind | Value |
|---|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Secret | The full contents of the updater private key file (one base64 line) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Secret | That key's password |
| `VITE_CF_WORKERS_API` | Variable | The hosted Cloudflare Workers API URL (`https://`). Required: the release fails without it |

The release stops at its first job if the signing key is missing.

**The updater key can't be replaced.** Installed copies of Euclid only accept updates signed with the private key that matches `plugins.updater.pubkey` in `apps/desktop/src-tauri/tauri.conf.json`. If the private key or its password is lost, those copies can never update again, and their users have to download a new installer by hand. Keep both in a password manager as well as in GitHub.

## What a release contains

| File | Platform | Notes |
|---|---|---|
| `Euclid_<version>_x64-setup.exe` | Windows | Installer, also used by the in-app updater |
| `Euclid_<version>_aarch64.dmg` | macOS (Apple Silicon) | Installer |
| `Euclid_<version>_aarch64.app.tar.gz` | macOS (Apple Silicon) | In-app updates only |
| `Euclid_<version>_amd64.AppImage` | Linux | App, also used by the in-app updater |
| `latest.json` | All | Versions, download links and signatures for the in-app updater |

The app checks `https://github.com/ArivAfonso/euclid/releases/latest/download/latest.json`. GitHub serves that from the newest **published, non-prerelease** release, so drafts and prereleases never reach installed apps. `latest.json` is written by `.github/scripts/updater-release.mjs`.

None of the installers is code-signed. Windows shows a SmartScreen warning on first install, and an "unknown publisher" admin prompt for each update (Euclid installs for all users). macOS builds are ad-hoc signed, so Gatekeeper asks users to allow the app in **System Settings → Privacy & Security** the first time.

## Building a signed release locally

`npm run build` in `apps/desktop` builds unsigned installers and needs no key. To also build the updater files, as CI does:

```sh
export TAURI_SIGNING_PRIVATE_KEY="$HOME/.tauri/euclid-updater.key"   # path or contents
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="…"
npm run build:release
```
