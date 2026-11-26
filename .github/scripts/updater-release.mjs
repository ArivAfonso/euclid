#!/usr/bin/env node
/**
 * Release files for the Tauri desktop app (used by .github/workflows/release.yml).
 *
 *   collect   Runs on each build machine after `npm run build:release`. Copies
 *             the installer and the updater bundle out of Tauri's bundle folder,
 *             and writes a small JSON file with the updater bundle's signature.
 *
 *   manifest  Runs once, after every platform has been built. Merges those JSON
 *             files into `latest.json`, the file the in-app updater downloads
 *             from `releases/latest/download/latest.json`.
 *
 * Usage:
 *   node updater-release.mjs collect  --bundle-dir <dir> --out <dir> --version <x.y.z>
 *   node updater-release.mjs manifest --assets <dir> --version <x.y.z> --repo <owner/name> [--notes <text>]
 *
 * Node built-ins only, so it runs straight after checkout.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'

const FRAGMENT_PREFIX = 'updater-'

function fail(message) {
  console.error(`error: ${message}`)
  process.exit(1)
}

/** The updater's platform key: `{os}-{arch}`, as tauri-plugin-updater names them */
function platformKey(platform = process.platform, arch = process.arch) {
  const os = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[platform]
  const cpu = { x64: 'x86_64', arm64: 'aarch64', ia32: 'i686' }[arch]
  if (!os || !cpu) fail(`unsupported build machine: ${platform} ${arch}`)
  return `${os}-${cpu}`
}

/** The one file in `dir` whose name matches `test`. Fails on none or several. */
function findOne(dir, test, what) {
  if (!existsSync(dir)) fail(`${what}: folder ${dir} does not exist`)
  const matches = readdirSync(dir).filter(test)
  if (matches.length !== 1) {
    fail(`${what}: expected one file in ${dir}, found ${matches.length} (${matches.join(', ') || 'none'})`)
  }
  return join(dir, matches[0])
}

/**
 * A `.sig` file is a base64-encoded minisign signature. `tauri build` writes the
 * app version into its trusted comment, and the app refuses updates whose
 * signed version differs from `latest.json` (`requireSignedVersion`), so a
 * stale signature here would break every update. Check it now instead.
 */
function checkSignedVersion(signature, version, sigPath) {
  const text = Buffer.from(signature, 'base64').toString('utf8')
  const trusted = text.split('\n').find((line) => line.startsWith('trusted comment:'))
  if (!trusted) fail(`${sigPath} has no trusted comment; is it a Tauri updater signature?`)
  // The CLI writes `... version:<x.y.z>`; match the whole token
  const signed = trusted.match(/(?:^|[\s\t])version:(\S+)/)?.[1]
  if (signed !== version) {
    fail(`${sigPath} is signed for version ${signed ?? '(none)'}, expected ${version}`)
  }
}

function collect({ 'bundle-dir': bundleDir, out, version }) {
  if (!bundleDir || !out || !version) fail('collect needs --bundle-dir, --out and --version')
  const key = platformKey()
  const versioned = (suffix) => (name) => name.includes(`_${version}_`) && name.endsWith(suffix)

  /** Files to publish, and the one the updater downloads */
  let installers
  let updater
  let updaterName
  if (key.startsWith('windows')) {
    // The NSIS installer is also the updater bundle
    updater = findOne(join(bundleDir, 'nsis'), versioned('-setup.exe'), 'NSIS installer')
    installers = [updater]
  } else if (key.startsWith('darwin')) {
    installers = [findOne(join(bundleDir, 'dmg'), versioned('.dmg'), 'DMG')]
    updater = findOne(join(bundleDir, 'macos'), (name) => name.endsWith('.app.tar.gz'), 'macOS updater bundle')
    // Tauri names it `Euclid.app.tar.gz`; add the version and architecture so
    // builds for other Macs can sit next to it in the same release
    const arch = key.split('-')[1]
    updaterName = basename(updater).replace(/\.app\.tar\.gz$/, `_${version}_${arch}.app.tar.gz`)
  } else {
    // The AppImage is also the updater bundle
    updater = findOne(join(bundleDir, 'appimage'), versioned('.AppImage'), 'AppImage')
    installers = [updater]
  }

  const sigPath = `${updater}.sig`
  if (!existsSync(sigPath)) {
    fail(`${sigPath} is missing. Build with \`npm run build:release\` and set TAURI_SIGNING_PRIVATE_KEY.`)
  }
  const signature = readFileSync(sigPath, 'utf8').trim()
  checkSignedVersion(signature, version, sigPath)

  mkdirSync(out, { recursive: true })
  for (const file of installers) copyFileSync(file, join(out, basename(file)))
  updaterName ??= basename(updater)
  if (!installers.includes(updater)) copyFileSync(updater, join(out, updaterName))

  const fragment = { platform: key, file: updaterName, signature }
  writeFileSync(join(out, `${FRAGMENT_PREFIX}${key}.json`), `${JSON.stringify(fragment, null, 2)}\n`)
  console.log(`collected ${[...installers.map((f) => basename(f)), updaterName].filter((v, i, a) => a.indexOf(v) === i).join(', ')} for ${key}`)
}

function manifest({ assets, version, repo, notes = '' }) {
  if (!assets || !version || !repo) fail('manifest needs --assets, --version and --repo')
  const fragments = readdirSync(assets).filter((name) => name.startsWith(FRAGMENT_PREFIX) && name.endsWith('.json'))
  if (!fragments.length) fail(`no ${FRAGMENT_PREFIX}*.json files in ${assets}`)

  const platforms = {}
  for (const name of fragments) {
    const { platform, file, signature } = JSON.parse(readFileSync(join(assets, name), 'utf8'))
    if (!existsSync(join(assets, file))) fail(`${name} points at ${file}, which is not in ${assets}`)
    if (platforms[platform]) fail(`two updater bundles for ${platform}`)
    checkSignedVersion(signature, version, name)
    platforms[platform] = {
      signature,
      url: `https://github.com/${repo}/releases/download/v${version}/${encodeURIComponent(file)}`,
    }
  }

  const latest = { version, notes, pub_date: new Date().toISOString(), platforms }
  writeFileSync(join(assets, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`)
  // The fragments are build plumbing, not release files
  for (const name of fragments) rmSync(join(assets, name))
  console.log(`latest.json for v${version}: ${Object.keys(platforms).sort().join(', ')}`)
}

const [command, ...rest] = process.argv.slice(2)
const { values } = parseArgs({
  args: rest,
  options: {
    'bundle-dir': { type: 'string' },
    out: { type: 'string' },
    assets: { type: 'string' },
    version: { type: 'string' },
    repo: { type: 'string' },
    notes: { type: 'string' },
  },
})

if (command === 'collect') collect(values)
else if (command === 'manifest') manifest(values)
else fail('usage: updater-release.mjs <collect|manifest> [options]')
