import { FabricImage, FabricText, IText as FabricIText, Textbox as FabricTextbox } from 'fabric'
import { Textbox } from '../object/Textbox'
import { IText } from '../object/IText'
import { ArcText } from '../object/ArcText'
import { VerticalText } from '../object/VerticalText'
import { Image } from '../object/Image'
import { SVGImage } from '../object/SVGImage'
import { WarpHost, installWarp, isWarped } from './warp.mixin'
import { enterWarpEditing, hasWarpHandles } from './warpControls'

// Base classes cover everything that inherits their methods; subclasses that
// override one of the patched methods (ArcText / VerticalText toSVG, …) get
// their own wrappers.
for (const klass of [FabricText, FabricIText, FabricTextbox, Textbox, IText, ArcText, VerticalText, FabricImage, Image, SVGImage]) {
  installWarp(klass)
}

// Cropping shows the plain image and its box; for a warped image a
// double-click edits the warp handles instead.
const baseDoubleClick = Image.prototype.doubleClickHandler
Image.prototype.doubleClickHandler = function (this: Image, e) {
  const host = this as unknown as WarpHost
  if (isWarped(host)) {
    if (hasWarpHandles(host)) enterWarpEditing(host)
    return
  }
  return baseDoubleClick.call(this, e)
}

export * from './warp.mixin'
export * from './warpControls'
