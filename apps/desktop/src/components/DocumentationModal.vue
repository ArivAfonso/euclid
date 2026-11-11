<template>
  <Dialog v-model:open="isOpen">
    <DialogContent class="max-w-2xl">
      <DialogHeader>
        <DialogTitle>
            Documentation
          </DialogTitle>
      </DialogHeader>
      
      <div class="overflow-y-auto max-h-[70vh] pr-4 space-y-4">
        <!-- Getting Started Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Getting Started
          </h3>
          <p class="text-[11px] text-prop-label leading-relaxed">
            Welcome to Euclid! This is a powerful design and content creation application built with modern web technologies.
            Start by creating a new file or opening an existing template to begin your creative journey.
          </p>
          <div class="space-y-1.5">
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">First Steps:</span>
              <span class="text-prop-label"> Choose a template or start with a blank canvas</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Interface Tour:</span>
              <span class="text-prop-label"> Explore the toolbar, panels, and canvas area</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Save Early:</span>
              <span class="text-prop-label"> Use Ctrl+S frequently to save your progress</span>
            </div>
          </div>
        </div>

        <!-- Canvas Basics Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Canvas Basics
          </h3>
          <div class="space-y-1.5">
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Navigation:</span>
              <span class="text-prop-label"> Left Click & Drag to pan, Scroll Wheel to zoom</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Selection:</span>
              <span class="text-prop-label"> Click elements to select, Shift+Click for multi-select</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Context Menu:</span>
              <span class="text-prop-label"> Right-click for quick actions and options</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Guides & Rulers:</span>
              <span class="text-prop-label"> Use View menu to toggle alignment guides</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Grid System:</span>
              <span class="text-prop-label"> Enable snap-to-grid for precise alignment</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Undo/Redo:</span>
              <span class="text-prop-label"> Ctrl+Z / Ctrl+Y, unlimited history</span>
            </div>
          </div>
        </div>

        <!-- Working with Elements Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Working with Elements
          </h3>
          <div class="space-y-2">
            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Text Elements</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Textbox:</span>
                <span class="text-prop-label"> Add and format text with custom fonts and sizes</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Vertical Text:</span>
                <span class="text-prop-label"> Create vertical text layouts</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Arc Text:</span>
                <span class="text-prop-label"> Text following curved paths</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Rich Formatting:</span>
                <span class="text-prop-label"> Bold, italic, underline, strikethrough</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Shape Elements</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Basic Shapes:</span>
                <span class="text-prop-label"> Rectangles, circles, triangles, polygons</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Custom Paths:</span>
                <span class="text-prop-label"> Draw freeform shapes with pen tool</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Lines & Arrows:</span>
                <span class="text-prop-label"> Straight lines, curved lines, arrows</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Boolean Operations:</span>
                <span class="text-prop-label"> Union, subtract, intersect shapes</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Media Elements</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Images:</span>
                <span class="text-prop-label"> Import PNG, JPG, SVG, WebP formats</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Image Matting:</span>
                <span class="text-prop-label"> Remove backgrounds automatically</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Charts & Graphs:</span>
                <span class="text-prop-label"> Create data visualizations</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">QR Codes:</span>
                <span class="text-prop-label"> Generate scannable QR codes</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Advanced Styling Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Advanced Styling & Effects
          </h3>
          <div class="space-y-2">
            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Appearance</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Fill & Stroke:</span>
                <span class="text-prop-label"> Solid colors, gradients, patterns</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Stroke Styles:</span>
                <span class="text-prop-label"> Width, cap, join, dash patterns</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Color Picker:</span>
                <span class="text-prop-label"> RGB, HSL, HEX color modes</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Effects & Filters</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Drop Shadow:</span>
                <span class="text-prop-label"> Offset, blur, color, opacity</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Inner Shadow:</span>
                <span class="text-prop-label"> Create depth with inset shadows</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Blur Effects:</span>
                <span class="text-prop-label"> Gaussian blur, motion blur</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Blend Modes:</span>
                <span class="text-prop-label"> Multiply, screen, overlay, etc.</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Typography</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Font Management:</span>
                <span class="text-prop-label"> Google Fonts integration, local fonts</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Text Spacing:</span>
                <span class="text-prop-label"> Character spacing, line height, kerning</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Text Effects:</span>
                <span class="text-prop-label"> Outline, glow, gradient text</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Tools & Features Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Tools & Features
          </h3>
          <div class="space-y-2">
            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Drawing Tools</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Pen Tool:</span>
                <span class="text-prop-label"> Create smooth curves and paths</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Brush Tool:</span>
                <span class="text-prop-label"> Freehand drawing with pressure sensitivity</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Shape Builder:</span>
                <span class="text-prop-label"> Combine and subtract shapes</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Selection Tools</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Magic Wand:</span>
                <span class="text-prop-label"> Select by color similarity</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Lasso Tool:</span>
                <span class="text-prop-label"> Freeform selection</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Object Selection:</span>
                <span class="text-prop-label"> Smart object recognition</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Transform Tools</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Rotate:</span>
                <span class="text-prop-label"> Free rotation with angle snapping</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Scale:</span>
                <span class="text-prop-label"> Resize with aspect ratio lock</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Skew & Distort:</span>
                <span class="text-prop-label"> Perspective and warp transformations</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Export & File Formats Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Export & File Formats
          </h3>
          <div class="space-y-2">
            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Image Formats</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">PNG:</span>
                <span class="text-prop-label"> Lossless, transparent backgrounds</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">JPG/JPEG:</span>
                <span class="text-prop-label"> Compressed, smaller file sizes</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">SVG:</span>
                <span class="text-prop-label"> Vector format, scalable</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">WebP:</span>
                <span class="text-prop-label"> Modern format, best compression</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Document Formats</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">PDF:</span>
                <span class="text-prop-label"> Print-ready, multi-page support</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">EPS:</span>
                <span class="text-prop-label"> Vector format for print</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">AI:</span>
                <span class="text-prop-label"> Adobe Illustrator format</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Export Options</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Quality Settings:</span>
                <span class="text-prop-label"> Control compression and quality</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Batch Export:</span>
                <span class="text-prop-label"> Export multiple formats at once</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Custom Sizes:</span>
                <span class="text-prop-label"> Define custom export dimensions</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Keyboard Shortcuts Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Keyboard Shortcuts
          </h3>
          <div class="grid grid-cols-3 gap-2">
            <div class="space-y-1">
              <h5 class="text-[11px] font-medium text-prop-value">File Operations</h5>
              <div class="text-[10px] space-y-0.5">
                <div><span class="font-semibold">Ctrl+N</span> New File</div>
                <div><span class="font-semibold">Ctrl+O</span> Open File</div>
                <div><span class="font-semibold">Ctrl+S</span> Save</div>
                <div><span class="font-semibold">Ctrl+Shift+S</span> Save As</div>
                <div><span class="font-semibold">Ctrl+P</span> Print</div>
                <div><span class="font-semibold">Ctrl+E</span> Export</div>
              </div>
            </div>

            <div class="space-y-1">
              <h5 class="text-[11px] font-medium text-prop-value">Edit Operations</h5>
              <div class="text-[10px] space-y-0.5">
                <div><span class="font-semibold">Ctrl+Z</span> Undo</div>
                <div><span class="font-semibold">Ctrl+Y</span> Redo</div>
                <div><span class="font-semibold">Ctrl+X</span> Cut</div>
                <div><span class="font-semibold">Ctrl+C</span> Copy</div>
                <div><span class="font-semibold">Ctrl+V</span> Paste</div>
                <div><span class="font-semibold">Ctrl+A</span> Select All</div>
                <div><span class="font-semibold">Delete</span> Delete</div>
                <div><span class="font-semibold">Ctrl+D</span> Duplicate</div>
              </div>
            </div>

            <div class="space-y-1">
              <h5 class="text-[11px] font-medium text-prop-value">Tools & View</h5>
              <div class="text-[10px] space-y-0.5">
                <div><span class="font-semibold">V</span> Selection Tool</div>
                <div><span class="font-semibold">T</span> Text Tool</div>
                <div><span class="font-semibold">M</span> Rectangle Tool</div>
                <div><span class="font-semibold">L</span> Line Tool</div>
                <div><span class="font-semibold">Ctrl++</span> Zoom In</div>
                <div><span class="font-semibold">Ctrl+-</span> Zoom Out</div>
                <div><span class="font-semibold">Ctrl+0</span> Fit to Screen</div>
                <div><span class="font-semibold">F11</span> Fullscreen</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Performance & Optimization Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Performance & Optimization
          </h3>
          <div class="space-y-1.5">
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Canvas Size:</span>
              <span class="text-prop-label"> Larger canvases may impact performance</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Image Resolution:</span>
              <span class="text-prop-label"> High-res images can slow down rendering</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Layer Management:</span>
              <span class="text-prop-label"> Group elements to improve performance</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Effects Usage:</span>
              <span class="text-prop-label"> Complex effects may reduce responsiveness</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Memory Usage:</span>
              <span class="text-prop-label"> Monitor RAM usage with large projects</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Auto-Save:</span>
              <span class="text-prop-label"> Enabled by default to prevent data loss</span>
            </div>
          </div>
        </div>

        <!-- Troubleshooting Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Troubleshooting
          </h3>
          <div class="space-y-2">
            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Common Issues</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Slow Performance:</span>
                <span class="text-prop-label"> Reduce canvas size or disable effects</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">File Won't Save:</span>
                <span class="text-prop-label"> Check disk space and file permissions</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Elements Not Visible:</span>
                <span class="text-prop-label"> Check layer visibility and opacity</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Fonts Not Loading:</span>
                <span class="text-prop-label"> Verify internet connection for Google Fonts</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <h4 class="text-[11px] font-medium text-prop-title select-none">Recovery Options</h4>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Auto-Recovery:</span>
                <span class="text-prop-label"> Automatic backup of unsaved work</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Version History:</span>
                <span class="text-prop-label"> Access previous versions of your file</span>
              </div>
              <div class="text-[11px]">
                <span class="font-semibold text-prop-value">Backup Files:</span>
                <span class="text-prop-label"> Located in user data directory</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Pro Tips Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Pro Tips & Best Practices
          </h3>
          <ul class="space-y-1">
            <li class="text-[11px] text-prop-label">
              • Use guides and rulers to align elements perfectly
            </li>
            <li class="text-[11px] text-prop-label">
              • Group elements together to manage them as one object
            </li>
            <li class="text-[11px] text-prop-label">
              • Use layers panel to organize your elements hierarchically
            </li>
            <li class="text-[11px] text-prop-label">
              • Experiment with blend modes for creative effects
            </li>
            <li class="text-[11px] text-prop-label">
              • Save templates for reusable designs and layouts
            </li>
            <li class="text-[11px] text-prop-label">
              • Use keyboard shortcuts to speed up your workflow
            </li>
            <li class="text-[11px] text-prop-label">
              • Create custom color palettes for consistent branding
            </li>
            <li class="text-[11px] text-prop-label">
              • Use the transform panel for precise positioning
            </li>
            <li class="text-[11px] text-prop-label">
              • Leverage smart guides for automatic alignment
            </li>
            <li class="text-[11px] text-prop-label">
              • Export at multiple resolutions for different use cases
            </li>
          </ul>
        </div>

        <!-- API & Extensions Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            API & Extensions
          </h3>
          <div class="space-y-1.5">
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Plugin System:</span>
              <span class="text-prop-label"> Extend functionality with custom plugins</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">REST API:</span>
              <span class="text-prop-label"> Programmatic access to core features</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">WebSocket Integration:</span>
              <span class="text-prop-label"> Real-time collaboration support</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Custom Tools:</span>
              <span class="text-prop-label"> Build specialized drawing tools</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Export Scripts:</span>
              <span class="text-prop-label"> Automate export workflows</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Theme Customization:</span>
              <span class="text-prop-label"> Create custom UI themes</span>
            </div>
          </div>
        </div>

        <!-- Community & Resources Section -->
        <div class="space-y-2 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
          <h3 class="text-[11px] font-semibold text-prop-title select-none">
            Community & Resources
          </h3>
          <div class="space-y-1.5">
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Documentation:</span>
              <span class="text-prop-label"> Comprehensive online documentation</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Tutorials:</span>
              <span class="text-prop-label"> Video tutorials and step-by-step guides</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Community Forum:</span>
              <span class="text-prop-label"> Get help from other users</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Plugin Marketplace:</span>
              <span class="text-prop-label"> Download community-created plugins</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">Template Library:</span>
              <span class="text-prop-label"> Free and premium design templates</span>
            </div>
            <div class="text-[11px]">
              <span class="font-semibold text-prop-value">GitHub Repository:</span>
              <span class="text-prop-label"> Open source code and issue tracking</span>
            </div>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button 
          @click="isOpen = false"
          class="h-7 text-[11px] px-3"
          variant="outline"
        >
          Close
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

const props = defineProps<{
  open?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const isOpen = ref(props.open ?? false)

watch(isOpen, (value) => {
  emit('update:open', value)
})

watch(() => props.open, (value) => {
  if (value !== undefined) {
    isOpen.value = value
  }
})
</script>

<style scoped>
:deep(.radix-dialog-overlay) {
  background-color: transparent !important;
}
</style>
