'use client'

import { useEffect } from 'react'
import { TILE_PRODUCT, track } from '@/lib/metaPixel'

// ViewContent for the Tile product page, once per page load.
export default function PixelViewContent() {
  useEffect(() => {
    track('ViewContent', TILE_PRODUCT)
  }, [])
  return null
}
