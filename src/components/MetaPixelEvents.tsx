'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { TILE_PIXEL, track } from '@/lib/metaPixel'

// Links to us on WhatsApp (not wa.me/?text= share links, which have no number)
const WHATSAPP = /^https?:\/\/(wa\.me\/\d|api\.whatsapp\.com\/send|(web\.)?whatsapp\.com\/send)/i
// Razorpay payment links, pages and buttons
const RAZORPAY = /^https?:\/\/([a-z0-9-]+\.)*(rzp\.io|razorpay\.me|razorpay\.com)(\/|$)/i

export default function MetaPixelEvents() {
  const pathname = usePathname()
  // Starts at the first page's path, so the initial mount sends nothing (the base code in <head> sent that PageView).
  // Refs survive React StrictMode's remount, so its re-run effect sees the same path and sends nothing either.
  const prevPath = useRef(pathname)

  // One PageView for each client-side navigation to a new path.
  useEffect(() => {
    if (pathname === prevPath.current) return
    prevPath.current = pathname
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
