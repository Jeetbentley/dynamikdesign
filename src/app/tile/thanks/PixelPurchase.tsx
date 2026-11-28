'use client'

import { useEffect } from 'react'
import { TILE_PRODUCT, track } from '@/lib/metaPixel'

// Purchase, sent once per order. Razorpay's payment id (from the redirect URL) is the event ID, and ids already sent
// are remembered in localStorage, so a reload or revisit doesn't count the order again. Without an id: once per session.
const SEEN_KEY = 'tile_purchase_ids'
const SESSION_KEY = 'tile_purchase_sent'

export default function PixelPurchase() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = (params.get('razorpay_payment_id') || params.get('payment_id') || '').trim()
    try {
      if (id) {
        const seen: string[] = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')
        if (seen.includes(id)) return
        localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, id].slice(-20)))
      } else {
        if (sessionStorage.getItem(SESSION_KEY)) return
        sessionStorage.setItem(SESSION_KEY, '1')
      }
    } catch {
      // Storage blocked (private mode etc.): send anyway; the event ID still lets Meta drop duplicates.
    }
    track('Purchase', { ...TILE_PRODUCT, num_items: 1 }, id ? { eventID: id } : undefined)
  }, [])
  return null
}
