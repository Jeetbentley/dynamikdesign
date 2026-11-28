'use client'

import { useEffect, useRef } from 'react'
import { TILE_PRODUCT, track } from '@/lib/metaPixel'

// ViewContent for the Tile product page, once per visit to it. The ref survives React StrictMode's remount,
// so the re-run effect doesn't send it twice.
export default function PixelViewContent() {
  const sent = useRef(false)
  useEffect(() => {
    if (sent.current) return
    sent.current = true
    track('ViewContent', TILE_PRODUCT)
  }, [])
  return null
}
