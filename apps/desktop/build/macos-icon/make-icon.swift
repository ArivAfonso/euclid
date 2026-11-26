// Builds the macOS app icon (src-tauri/icons/icon.icns) from artwork.png:
// the artwork on a maroon rounded-square plate, as macOS app icons are drawn.
// Windows (icon.ico) and Linux (the PNGs) keep the plain artwork.
//
// Run from apps/desktop after changing artwork.png, or after `tauri icon`
// (which overwrites icon.icns with the plain artwork):
//
//   swift build/macos-icon/make-icon.swift
//
// Layout follows Apple's macOS icon template: 1024 canvas, 824 plate inset
// 100 with a 185.4 corner radius, and a soft drop shadow under the plate.
import AppKit
import CoreGraphics

let here = URL(fileURLWithPath: #filePath).absoluteURL.deletingLastPathComponent()
let artworkURL = here.appendingPathComponent("artwork.png")
let icnsURL = here.appendingPathComponent("../../src-tauri/icons/icon.icns").standardizedFileURL

let canvas: CGFloat = 1024
let plateSize: CGFloat = 824
let cornerRadius: CGFloat = 185.4
/** Artwork width as a share of the plate */
let artworkScale: CGFloat = 0.82

let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!

func bitmap(_ side: Int) -> CGContext {
  let ctx = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: 0,
                      space: sRGB, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.interpolationQuality = .high
  return ctx
}

func renderIcon(artwork: CGImage) -> CGImage {
  let ctx = bitmap(Int(canvas))
  let inset = (canvas - plateSize) / 2
  let plateRect = CGRect(x: inset, y: inset, width: plateSize, height: plateSize)
  let plate = CGPath(roundedRect: plateRect, cornerWidth: cornerRadius, cornerHeight: cornerRadius, transform: nil)

  // Drop shadow (y points up here, so a negative offset falls downward)
  ctx.saveGState()
  ctx.setShadow(offset: CGSize(width: 0, height: -10), blur: 28, color: CGColor(gray: 0, alpha: 0.35))
  ctx.addPath(plate)
  ctx.setFillColor(CGColor(srgbRed: 0.24, green: 0.03, blue: 0.07, alpha: 1))
  ctx.fillPath()
  ctx.restoreGState()

  // Plate: deep maroon, lighter at the top. Darker than the artwork's rose-maroon
  // back layer so the layers stay apart.
  ctx.saveGState()
  ctx.addPath(plate)
  ctx.clip()
  let colors = [CGColor(srgbRed: 0.38, green: 0.06, blue: 0.11, alpha: 1), CGColor(srgbRed: 0.17, green: 0.02, blue: 0.05, alpha: 1)]
  let gradient = CGGradient(colorsSpace: sRGB, colors: colors as CFArray, locations: [0, 1])!
  ctx.drawLinearGradient(gradient, start: CGPoint(x: 0, y: plateRect.maxY), end: CGPoint(x: 0, y: plateRect.minY), options: [])

  let side = plateSize * artworkScale
  ctx.draw(artwork, in: CGRect(x: (canvas - side) / 2, y: (canvas - side) / 2, width: side, height: side))
  ctx.restoreGState()

  // Hairline edge so the plate reads on dark wallpapers
  ctx.addPath(plate)
  ctx.setLineWidth(2)
  ctx.setStrokeColor(CGColor(gray: 1, alpha: 0.10))
  ctx.strokePath()

  return ctx.makeImage()!
}

func writePNG(_ image: CGImage, side: Int, to url: URL) throws {
  let ctx = bitmap(side)
  ctx.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
  let data = NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!
  try data.write(to: url)
}

guard let artwork = NSImage(contentsOf: artworkURL)?.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
  fatalError("Could not read \(artworkURL.path)")
}
let icon = renderIcon(artwork: artwork)

// Next to this script rather than in the system temp folder, which iconutil can't always read
let iconset = here.appendingPathComponent("Euclid.iconset")
try? FileManager.default.removeItem(at: iconset)
try FileManager.default.createDirectory(at: iconset, withIntermediateDirectories: true)
defer { try? FileManager.default.removeItem(at: iconset) }

for points in [16, 32, 128, 256, 512] {
  try writePNG(icon, side: points, to: iconset.appendingPathComponent("icon_\(points)x\(points).png"))
  try writePNG(icon, side: points * 2, to: iconset.appendingPathComponent("icon_\(points)x\(points)@2x.png"))
}

let iconutil = Process()
iconutil.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
iconutil.arguments = ["-c", "icns", iconset.path, "-o", icnsURL.path]
try iconutil.run()
iconutil.waitUntilExit()
guard iconutil.terminationStatus == 0 else { fatalError("iconutil failed") }
print("Wrote \(icnsURL.path)")
