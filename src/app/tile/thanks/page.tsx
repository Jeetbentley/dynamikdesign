import type { Metadata } from 'next'
import Link from 'next/link'
import TileShell, { pillOrange, pillOutline } from '../TileShell'
import { body, eyebrow, h2 } from '@/app/products/tile/tileStyles'
import { legal, waHref } from '@/data/legal'
import PixelPurchase from './PixelPurchase'

// Where Razorpay sends buyers after paying. Not linked from the site and not indexed.
export const metadata: Metadata = {
  title: 'Thank you — Dynamik Design Lab',
  robots: { index: false },
}

export default function TileThanksPage() {
  return (
    <TileShell>
      <PixelPurchase />
      <section className="px-6 pb-28 pt-20 sm:pt-28">
        <div className="mx-auto max-w-[760px]">
          <p className={eyebrow}>Order confirmed</p>
          <h1 className={`mb-6 ${h2}`}>Thank you! Your Tile is on its way.</h1>
          <p className={`mb-10 max-w-[52ch] ${body}`}>
            You&apos;ll get a WhatsApp confirmation from Team Dynamik shortly. We dispatch within {legal.dispatchWorkingDays}{' '}
            working days.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link href="/tile/start" className={pillOrange}>
              Set up your Tile
            </Link>
            <a href={waHref(legal.phone)} target="_blank" rel="noopener noreferrer" className={pillOutline}>
              WhatsApp us
            </a>
          </div>
        </div>
      </section>
    </TileShell>
  )
}
