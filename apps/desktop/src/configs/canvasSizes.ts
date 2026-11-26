/** Ready-made page sizes, in px: picked for a new design (Projects) and for resizing one (Canvas panel) */
export interface CanvasSize {
  id: string
  name: string
  description: string
  width: number
  height: number
  category: 'social' | 'web' | 'custom'
  aspectRatio?: string
}

export const CANVAS_SIZES: CanvasSize[] = [
  // Social Media
  { id: 'instagram-post', name: 'Instagram Post', description: '1080 × 1080 px', width: 1080, height: 1080, category: 'social', aspectRatio: '1:1' },
  { id: 'instagram-portrait', name: 'Instagram Portrait', description: '1080 × 1350 px', width: 1080, height: 1350, category: 'social', aspectRatio: '4:5' },
  { id: 'instagram-story', name: 'Instagram Story', description: '1080 × 1920 px', width: 1080, height: 1920, category: 'social', aspectRatio: '9:16' },
  { id: 'facebook-post', name: 'Facebook Post', description: '1200 × 630 px', width: 1200, height: 630, category: 'social', aspectRatio: '1.91:1' },
  { id: 'twitter-post', name: 'Twitter Post', description: '1200 × 675 px', width: 1200, height: 675, category: 'social', aspectRatio: '16:9' },
  { id: 'linkedin-post', name: 'LinkedIn Post', description: '1200 × 627 px', width: 1200, height: 627, category: 'social', aspectRatio: '1.91:1' },
  { id: 'youtube-thumb', name: 'YouTube Thumbnail', description: '1280 × 720 px', width: 1280, height: 720, category: 'social', aspectRatio: '16:9' },

  // Web & Digital
  { id: 'desktop-hd', name: 'Desktop HD', description: '1920 × 1080 px', width: 1920, height: 1080, category: 'web', aspectRatio: '16:9' },
  { id: 'desktop-4k', name: 'Desktop 4K', description: '3840 × 2160 px', width: 3840, height: 2160, category: 'web', aspectRatio: '16:9' },
  { id: 'tablet', name: 'Tablet', description: '768 × 1024 px', width: 768, height: 1024, category: 'web', aspectRatio: '3:4' },
  { id: 'mobile', name: 'Mobile', description: '375 × 812 px', width: 375, height: 812, category: 'web', aspectRatio: '9:19.5' },
  { id: 'banner', name: 'Web Banner', description: '728 × 90 px', width: 728, height: 90, category: 'web', aspectRatio: '8.09:1' },
  { id: 'square', name: 'Square', description: '1000 × 1000 px', width: 1000, height: 1000, category: 'web', aspectRatio: '1:1' },
]
