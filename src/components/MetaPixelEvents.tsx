'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { TILE_PIXEL, track } from '@/lib/metaPixel'

// Links to us on WhatsApp (not wa.me/?text= share links, which have no number)
const WHATSAPP = /^https?:\/\/(wa\.me\/\d|api\.whatsapp\.com\/send|(web\.)?whatsapp\.com\/send)/i
// Razorpay payment links, pages and buttons
const RAZORPAY = /^https?:\/\/([a-z0-9-]+\.)*(rzp\.io|razorpay\.me|razorpay\.com)(\/|$)/i

// The path the last PageView was sent for. Module-level, so React StrictMode's remount (which re-runs effects)
// sees the same path and doesn't send it again.
let lastPath: string | null = null

export default function MetaPixelEvents() {
  const pathname = usePathname()

  // The base code sends the first PageView; this sends one for each client-side navigation after it.
  useEffect(() => {
    if (lastPath === null) {
      lastPath = pathname
      return
    }
    if (pathname === lastPath) return
    lastPath = pathname
    track('PageView')
  }, [pathname])

  // One listener for every WhatsApp and Razorpay link on the site, present and future.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a) return
      const href = a.href
      if (WHATSAPP.test(href)) {
        track('Contact')
      } else if (RAZORPAY.test(href)) {
        track('InitiateCheckout', TILE_PIXEL)
        // Same-tab navigation would cancel the request, so leave a moment for it to go out.
        // New tabs and modified clicks keep this page open and need no delay.
        const sameTab = !a.target || a.target === '_self'
        if (sameTab && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault()
          setTimeout(() => window.location.assign(href), 300)
        }
      }
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  return null
}
