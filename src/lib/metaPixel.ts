import { tileLaunch } from '@/data/tile-launch'

// Meta Pixel. The base code (init + first PageView) is inline in the root layout's <head>;
// MetaPixelEvents adds PageView on client-side navigation plus the Contact and InitiateCheckout clicks.
// fbq.disablePushState stops fbevents.js sending its own PageView on history changes: Next.js rewrites the history
// entry as the page loads, which would count a second PageView. Client-side navigation is tracked by MetaPixelEvents.
export const META_PIXEL_ID = '1122911740610232'

// The price shown on the product page (the founders price), from the single source for Tile prices.
export const TILE_PIXEL = { content_ids: ['tile'], value: tileLaunch.foundersPrice, currency: 'INR' }
export const TILE_PRODUCT = { content_name: 'Tile', content_type: 'product', ...TILE_PIXEL }

type Fbq = (cmd: 'track', event: string, params?: Record<string, unknown>, options?: { eventID?: string }) => void

// Safe to call anywhere: does nothing on the server, or if the pixel was blocked.
export function track(event: string, params?: Record<string, unknown>, options?: { eventID?: string }) {
  if (typeof window === 'undefined') return
  const fbq = (window as unknown as { fbq?: Fbq }).fbq
  if (typeof fbq !== 'function') return
  if (options) fbq('track', event, params, options)
  else fbq('track', event, params)
}

export const pixelBaseCode = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq.disablePushState=!0;fbq('init','${META_PIXEL_ID}');fbq('track','PageView');`

// Fallback for browsers without JavaScript
export const pixelNoscript = `<img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1" />`
