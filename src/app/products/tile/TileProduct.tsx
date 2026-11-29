'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import TileDevice, { ChinSwatches, type Chin, type Lit } from './TileDevice'
import TileNight from './TileNight'
import TileWaitlist from './TileWaitlist'
import TileDesign from './TileDesign'
import TileDay from './TileDay'
import TileRoom, { type RoomPhoto } from './TileRoom'
import {
  amberClock,
  clockGrid,
  EMBERS_START,
  embersCells,
  embersStep,
  FOCUS_TOTAL_MS,
  focusPreview,
  focusTimerCells,
  formatLeft,
  LAMP_EFFECTS,
  LAMP_STEP_MS,
  lampCells,
  type Cells,
  type LampId,
} from './tileSim'
import { discountLabel, inr, salesOpenLabel, shipsFromLine, tileLaunch } from '@/data/tile-launch'
import { visibleFaqs, visibleSpecs } from '@/data/tile'
import { legal, telHref, warrantyLabel } from '@/data/legal'
import { body, card, eyebrow, h2, h3, mono } from './tileStyles'

const IS_SALES = tileLaunch.mode === 'sales'
// In sales mode every Buy button opens Razorpay in the same tab (MetaPixelEvents sends InitiateCheckout first)
const CTA = IS_SALES
  ? { href: tileLaunch.checkoutUrl, label: 'Buy Tile', nav: 'Buy' }
  : { href: '#waitlist', label: 'Join the Founders Batch', nav: 'Join' }

const ORANGE = '#F0641E'

type Mode = 'clock' | 'lamp' | 'canvas' | 'focus'
interface Brush extends Lit {
  name: string
  swatch: string
}

const BRUSHES: Brush[] = [
  { name: 'Warm white', swatch: '#FBE1CC', center: '#FBF4E6', edge: '#FBD6BC', glow: 'rgba(255,128,80,0.8)' },
  { name: 'Ice', swatch: '#6FDDFB', center: '#ADF8FC', edge: '#5FD9FA', glow: 'rgba(45,140,255,0.8)' },
  { name: 'Orange', swatch: '#FF7A2E', center: '#FFC08F', edge: '#FF6A1A', glow: 'rgba(255,90,20,0.8)' },
  { name: 'Purple', swatch: '#A56BF2', center: '#E4D2FF', edge: '#A56BF2', glow: 'rgba(150,95,240,0.8)' },
  { name: 'Pink', swatch: '#F39AD6', center: '#FFE3F4', edge: '#F39AD6', glow: 'rgba(240,120,200,0.8)' },
]

const LAMP: Lit = { center: '#FFF8EC', edge: '#FFE3B3', glow: 'rgba(255,190,110,0.55)' }

// "14:39", as on the product photo. Values are BRUSHES indexes, -1 is off.
const CLOCK: number[] = (() => {
  const a = Array(64).fill(-1)
  const warm = [[0,1],[1,0],[1,1],[2,1],[3,1],[0,4],[1,4],[2,4],[2,5],[0,6],[1,6],[3,6]]
  const ice = [[4,1],[4,2],[5,2],[5,3],[6,3],[7,1],[7,2],[4,5],[4,6],[5,5],[5,7],[6,5],[6,6],[6,7],[7,7]]
  warm.forEach(([y, x]) => (a[y * 8 + x] = 0))
  ice.forEach(([y, x]) => (a[y * 8 + x] = 1))
  return a
})()

// Visitor's local time, updated when the minute changes. Starts on the photo's 14:39 so server and client match.
function useLiveClock() {
  const [grid, setGrid] = useState<number[]>(CLOCK)
  useEffect(() => {
    let last = ''
    const tick = () => {
      const now = new Date()
      const key = `${now.getHours()}:${now.getMinutes()}`
      if (key === last) return
      last = key
      setGrid(clockGrid(now.getHours(), now.getMinutes()))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return grid
}

const HEART = ['........', '.##..##.', '########', '########', '.######.', '..####..', '...##...', '........']
  .join('')
  .split('')
  .map((ch) => (ch === '#' ? 4 : -1))

const HERO_HINT: Record<Mode, string> = {
  clock: 'Tap to try. The app does a lot more.',
  lamp: 'Tap to try. The app does a lot more.',
  canvas: 'Tap to try. The app does a lot more.',
  focus: 'A 5-minute focus timer, running now. Reminders scroll across the screen.',
}
const HERO_ALT: Record<Mode, string> = {
  clock: 'Tile showing the current time in pixel digits',
  lamp: 'Tile as a lamp',
  canvas: 'Tile’s 8 by 8 pixel screen. Choose a colour below, then tap pixels to draw',
  focus: 'Tile as a focus timer: the lit square drains as time runs out, and reminders scroll across the screen',
}

// Runs `onStep` every `stepMs` with requestAnimationFrame, only while `ref` is on screen.
// Does nothing for visitors who prefer reduced motion (they see a still frame).
// With `reducedStepMs`, reduced-motion visitors still get a slow tick (e.g. a countdown), flagged `reduced`.
function useFrameLoop(
  ref: RefObject<Element>,
  active: boolean,
  stepMs: number,
  onStep: (now: number, reduced: boolean) => void,
  reducedStepMs?: number,
) {
  const step = useRef(onStep)
  step.current = onStep
  useEffect(() => {
    const el = ref.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!active || !el || (reduced && !reducedStepMs)) return
    const every = reduced ? reducedStepMs! : stepMs
    let raf = 0
    let last = 0
    const loop = (now: number) => {
      if (now - last >= every) {
        last = now
        step.current(now, reduced)
      }
      raf = requestAnimationFrame(loop)
    }
    const start = () => {
      if (!raf) raf = requestAnimationFrame(loop)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()))
    io.observe(el)
    return () => {
      stop()
      io.disconnect()
    }
  }, [ref, active, stepMs, reducedStepMs])
}

const toCells = (grid: number[]) => grid.map((v) => (v >= 0 ? BRUSHES[v] : null))

const MODES: { id: Mode; label: string; n: string; text: string; points: string[] }[] = [
  {
    id: 'clock', label: 'Clock', n: '01',
    text: 'Big, chunky digits you can read from across the room, in your colours.',
    points: ['Glance and Blocks faces', '12 or 24 hour', 'Amber, Ice, Mono or your own colours', 'Optional warm-red digits at night'],
  },
  {
    id: 'focus', label: 'Focus', n: '02',
    text: 'A focus timer for your desk, with reminders that scroll across the screen.',
    points: [
      'Focus timer: 25 min focus, 5 min break, longer break every 4 rounds',
      'A countdown you can read at a glance: the lit square drains as time runs out',
      'Up to 15 reminders that scroll their label across the screen (visual only)',
    ],
  },
  {
    id: 'lamp', label: 'Lamp', n: '03',
    text: 'A soft desk light, warm to cool white or any colour you like.',
    points: ['White light (Cool, Warm, Daylight)', '12 colours', 'Glow and Pixel effects'],
  },
  {
    id: 'canvas', label: 'Canvas', n: '04',
    text: 'Draw in the app and Tile shows it. Keep your favourites on Tile.',
    points: ['Save up to 10 drawings on Tile', 'Clear the screen from the app', 'Saved on Tile, even after a power cut'],
  },
]

const pill = 'inline-flex items-center rounded-full font-semibold uppercase tracking-[0.1em] !text-[#0B0B0C]'

// Waitlist mode: the founders terms under the price
const TRUST_WAITLIST = [
  legal.freeShipping && { label: 'Free shipping', href: '/shipping-policy' },
  { label: `${legal.returnWindowDays}-day returns`, href: '/refund-policy' },
  { label: `${warrantyLabel} warranty`, href: '/warranty' },
].filter((t): t is { label: string; href: string } => !!t)

// Sales mode: "Incl. GST · Free shipping across India · 6-month warranty"
const TRUST_SALES: { label: string; href?: string }[] = [
  { label: 'Incl. GST' },
  ...(legal.freeShipping ? [{ label: 'Free shipping across India', href: '/shipping-policy' }] : []),
  { label: `${warrantyLabel} warranty`, href: '/warranty' },
]

// Breaks only at the dot on narrow screens
const CHECKOUT_NOTE = (
  <>
    <span className="whitespace-nowrap">Secure checkout by Razorpay</span> ·{' '}
    <span className="whitespace-nowrap">UPI, cards, netbanking</span>
  </>
)

const SELLER: [string, ReactNode][] = [
  ['Product', 'Tile'],
  ...((IS_SALES
    ? [
        ['MRP', `${inr(tileLaunch.mrp)} (inclusive of all taxes)`],
        ['Price', `${inr(tileLaunch.sellingPrice)} (inclusive of all taxes)`],
      ]
    : [
        ['MRP', `${inr(tileLaunch.regularPrice)} (inclusive of all taxes)`],
        [
          'Founders price',
          <>
            {inr(tileLaunch.foundersPrice)} for the first {tileLaunch.foundersBatchSize} orders
            <br />
            <span className="text-[13px] text-[#85858D]">{shipsFromLine}</span>
          </>,
        ],
      ]) as [string, ReactNode][]),
  ['Country of origin', 'India'],
  ['Manufactured & sold by', `${legal.businessName}, ${legal.entity}, ${legal.registeredAddress}`],
  ['GSTIN', legal.gstin],
  [
    'Customer care',
    <>
      <a href={`mailto:${legal.email}`} className="text-[#EDEDEF] underline decoration-[#34343A] underline-offset-4 hover:decoration-[#F0641E]">{legal.email}</a>
      {' · '}
      <a href={telHref(legal.phone)} className="text-[#EDEDEF] underline decoration-[#34343A] underline-offset-4 hover:decoration-[#F0641E]">{legal.phone}</a>
      {' · '}
      {legal.supportHours}
    </>,
  ],
  [
    'Grievance officer',
    <Link key="g" href="/terms#grievance" className="text-[#EDEDEF] underline decoration-[#34343A] underline-offset-4 hover:decoration-[#F0641E]">
      {legal.grievanceOfficer.name}, {legal.grievanceOfficer.designation}
    </Link>,
  ],
]

function SalesPriceLine() {
  return (
    <div className="flex flex-col items-center">
      <p className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
        <span className="sr-only">Price</span>
        <span className="text-[36px] font-bold leading-none tracking-[-0.02em]">{inr(tileLaunch.sellingPrice)}</span>
        <span className="sr-only">MRP</span>
        {/* A diagonal slash instead of a line-through, which sat on the 9s and made ₹3,999 read as ₹3,000 */}
        <s className="relative inline-block px-0.5 leading-none text-[20px] text-[#85858D] no-underline">
          {inr(tileLaunch.mrp)}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[22%] bottom-[16%]"
            style={{
              background:
                'linear-gradient(to bottom right, transparent calc(50% - 1px), #F0641E calc(50% - 1px), #F0641E calc(50% + 1px), transparent calc(50% + 1px))',
            }}
          />
        </s>
        <span className="font-mono text-[13px] font-semibold uppercase tracking-[0.12em] text-[#F0641E]">{discountLabel}</span>
      </p>
      <ul aria-label="Buying terms" className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[12px] text-[#A3A3AB] sm:gap-x-2 sm:text-[13px]">
        {TRUST_SALES.map((t, i) => (
          // On phones the last item takes its own line, so no line starts with a dot
          <li
            key={t.label}
            className={`flex items-center justify-center gap-x-1.5 whitespace-nowrap sm:gap-x-2 ${i === TRUST_SALES.length - 1 ? 'basis-full sm:basis-auto' : ''}`}
          >
            {i > 0 && (
              <span aria-hidden="true" className={`text-[#55555C] ${i === TRUST_SALES.length - 1 ? 'hidden sm:inline' : ''}`}>
                ·
              </span>
            )}
            {t.href ? (
              <Link href={t.href} className="underline decoration-[#34343A] underline-offset-4 transition-colors hover:text-[#EDEDEF] hover:decoration-[#F0641E]">
                {t.label}
              </Link>
            ) : (
              t.label
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function WaitlistPriceLine() {
  return (
    <div className="flex flex-col items-center">
      <p className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
        <span className="sr-only">Regular price</span>
        {/* A diagonal slash instead of a line-through, which sat on the 9s and made ₹3,999 read as ₹3,000 */}
        <s className="relative inline-block px-0.5 leading-none text-[20px] text-[#85858D] no-underline">
          {inr(tileLaunch.regularPrice)}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[22%] bottom-[16%]"
            style={{
              background:
                'linear-gradient(to bottom right, transparent calc(50% - 1px), #F0641E calc(50% - 1px), #F0641E calc(50% + 1px), transparent calc(50% + 1px))',
            }}
          />
        </s>
        <span aria-hidden="true" className="text-[18px] text-[#55555C]">→</span>
        <span className="sr-only">Founders price</span>
        <span className="text-[36px] font-bold leading-none tracking-[-0.02em]">{inr(tileLaunch.foundersPrice)}</span>
        <span className="text-[16px] text-[#C9C9CF]">for the first {tileLaunch.foundersBatchSize} customers</span>
      </p>
      <p className="mt-2 text-[14px] text-[#C9C9CF]">{shipsFromLine}</p>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#85858D]">Inclusive of all taxes</p>
      <ul aria-label="Buying terms" className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[13px] text-[#A3A3AB]">
        {TRUST_WAITLIST.map((t, i) => (
          <li key={t.href} className="flex items-center gap-x-2">
            {i > 0 && <span aria-hidden="true" className="text-[#55555C]">·</span>}
            <Link href={t.href} className="underline decoration-[#34343A] underline-offset-4 transition-colors hover:text-[#EDEDEF] hover:decoration-[#F0641E]">
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

const PriceLine = IS_SALES ? SalesPriceLine : WaitlistPriceLine

export default function TileProduct({ photos }: { photos: RoomPhoto[] }) {
  const [mode, setMode] = useState<Mode>('clock')
  const [heroMode, setHeroMode] = useState<Mode>('clock')
  // One chin colour for every simulated Tile on the page; it also pre-selects the waitlist colour.
  const [chin, setChin] = useState<Chin>('blue')
  const [brush, setBrush] = useState(1)
  const clock = useLiveClock()
  const heroRef = useRef<HTMLDivElement>(null)

  // Lamp: opens on Embers; five effects to tap between.
  const [lamp, setLamp] = useState<LampId>('embers')
  const [lampFrame, setLampFrame] = useState<Cells>(() => embersCells(EMBERS_START))
  const embers = useRef<number[]>(EMBERS_START)
  const lampStart = useRef(0)
  const pickLamp = (id: LampId) => {
    setLamp(id)
    lampStart.current = performance.now()
    setLampFrame(id === 'embers' ? embersCells(embers.current) : lampCells(id, 0, () => 0.5))
  }

  // Focus: a 5-minute countdown in real time, with reminder previews at ~15 s and at 0:00.
  const [focusFrame, setFocusFrame] = useState<Cells>(() => focusTimerCells(FOCUS_TOTAL_MS))
  const [focusLeft, setFocusLeft] = useState(FOCUS_TOTAL_MS)
  const focusStart = useRef(0)
  const focusKey = useRef('')

  useEffect(() => {
    lampStart.current = performance.now()
    focusStart.current = performance.now()
    focusKey.current = ''
    if (heroMode === 'focus') {
      setFocusFrame(focusTimerCells(FOCUS_TOTAL_MS))
      setFocusLeft(FOCUS_TOTAL_MS)
    }
  }, [heroMode])

  useFrameLoop(
    heroRef,
    heroMode === 'lamp' || heroMode === 'focus',
    heroMode === 'lamp' ? LAMP_STEP_MS[lamp] : 35,
    (now, reduced) => {
      if (heroMode === 'lamp') {
        if (lamp === 'embers') {
          embers.current = embersStep(embers.current)
          setLampFrame(embersCells(embers.current))
        } else setLampFrame(lampCells(lamp, now - lampStart.current))
        return
      }
      // Reduced motion: the countdown keeps ticking once a second, without the scrolling reminders.
      const f = focusPreview(now - focusStart.current, !reduced)
      if (f.key === focusKey.current) return
      focusKey.current = f.key
      setFocusFrame(f.cells)
      setFocusLeft(f.leftMs)
    },
    heroMode === 'focus' ? 1000 : undefined,
  )

  // The hero canvas starts on the heart; Reset brings it back.
  const [edited, setEdited] = useState(false)
  const [paint, setPaint] = useState<number[]>(HEART)
  const erasing = useRef(false)

  const set = (i: number, v: number) => {
    setEdited(true)
    setPaint((p) => {
      if (p[i] === v) return p
      const next = p.slice()
      next[i] = v
      return next
    })
  }

  const canvas = {
    onDown: (i: number) => {
      erasing.current = paint[i] === brush
      set(i, erasing.current ? -1 : brush)
    },
    onEnter: (i: number, e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.buttons & 1) set(i, erasing.current ? -1 : brush)
    },
    onKey: (i: number) => set(i, paint[i] === brush ? -1 : brush),
  }

  const heroCells: Cells =
    heroMode === 'lamp'
      ? lampFrame
      : heroMode === 'focus'
        ? focusFrame
        : heroMode === 'canvas'
          ? toCells(paint)
          : amberClock(clock)

  const drewSomething = edited && paint.some((v) => v >= 0)
  const current = MODES.find((m) => m.id === mode)!
  const modeCells =
    mode === 'lamp'
      ? Array(64).fill(LAMP)
      : mode === 'canvas'
        ? toCells(drewSomething ? paint : HEART)
        : mode === 'focus'
          ? focusTimerCells(FOCUS_TOTAL_MS * 0.6)
          : amberClock(clock)
  const modeText =
    mode === 'canvas' && drewSomething ? 'That’s the drawing you made up top. Tile keeps it on screen until you change it.' : current.text

  return (
    <div className="font-grotesk bg-[#0B0B0C] text-[#EDEDEF] min-h-screen [&_a:hover]:text-[#F0641E]">
      {/* Tile bar — sits under the site navbar and moves to the top when the navbar hides */}
      <div
        className="sticky z-30 border-b border-[#1E1E22] bg-[rgba(11,11,12,0.82)] backdrop-blur-[14px] transition-[top] duration-300 ease-studio"
        style={{ top: 'var(--site-nav-offset, 68px)' }}
      >
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-6">
          <a href="#top" aria-label="Tile" className="flex items-center gap-2.5 text-[19px] font-bold uppercase tracking-[0.06em] text-[#EDEDEF]">
            <span className="grid grid-cols-[repeat(3,7px)] gap-[2px]">
              {[1, 1, 1, 0, 1, 0].map((on, i) => (
                <span key={i} className="h-[7px] w-[7px] rounded-[1.5px]" style={{ background: on ? ORANGE : 'transparent' }} />
              ))}
            </span>
            Tile
          </a>
          <nav aria-label="Tile" className="flex items-center gap-6 text-[12px] font-medium uppercase tracking-[0.14em]">
            <a href="#modes" className="hidden sm:inline text-[#EDEDEF]">Overview</a>
            <a href="#specs" className="hidden sm:inline text-[#EDEDEF]">Specs</a>
            <a href="#faq" className="hidden sm:inline text-[#EDEDEF]">Support</a>
            <a href={CTA.href} className={`${pill} min-h-10 px-[18px] text-[12px]`} style={{ background: ORANGE }}>
              {CTA.nav}
            </a>
          </nav>
        </div>
      </div>

      {/* Hero — the live canvas */}
      <section id="top" className="relative scroll-mt-[132px] overflow-hidden px-6 pb-24 pt-16 sm:pt-20 text-center">
        <p className={`mb-[22px] ${mono}`}>Retro pixels. Modern focus.</p>
        <h1 className="mx-auto mb-5 max-w-[12ch] text-[clamp(32px,9vw,52px)] font-bold uppercase leading-[0.92] tracking-[-0.035em]">
          Your desk, in 64&nbsp;pixels.
        </h1>
        <p className={`mx-auto mb-12 max-w-[38ch] !text-[clamp(17px,1.8vw,21px)] ${body}`}>
          A clock, a lamp and a tiny canvas you draw on. This one’s live — switch modes and make it yours.
        </p>

        <div className="relative mx-auto flex max-w-[460px] justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[-60px] left-1/2 h-[280px] w-[min(900px,180%)] -translate-x-1/2"
            style={{ background: 'radial-gradient(ellipse at center, rgba(95,217,250,0.22), rgba(240,100,30,0.14) 40%, transparent 70%)' }}
          />
          <div ref={heroRef} className="relative w-full drop-shadow-[0_50px_60px_rgba(240,100,30,0.28)]">
            <TileDevice
              cells={heroCells}
              chin={chin}
              interactive={heroMode === 'canvas' ? canvas : undefined}
              glow={heroMode === 'lamp' ? 18 : 16}
              alt={HERO_ALT[heroMode]}
            />
          </div>
        </div>

        <div className="relative mt-5">
          <ChinSwatches value={chin} onChange={setChin} />
        </div>

        <div role="group" aria-label="Mode" className="relative mx-auto mt-6 inline-flex rounded-full border border-[#26262B] bg-[#141416] p-1">
          {MODES.map((m) => {
            const on = heroMode === m.id
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => setHeroMode(m.id)}
                className="min-h-11 min-w-[70px] rounded-full px-3 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors sm:min-w-[96px] sm:px-5 sm:text-[12px] sm:tracking-[0.12em]"
                style={on ? { background: ORANGE, color: '#0B0B0C' } : { color: '#A3A3AB' }}
              >
                {m.label}
              </button>
            )
          })}
        </div>

        {/* Fixed height so switching modes doesn't move the price and buttons below */}
        <div className="mt-6 flex min-h-[156px] flex-col sm:min-h-[92px] items-center">
          <p className={mono}>{HERO_HINT[heroMode]}</p>
          {heroMode === 'canvas' && (
            <div role="group" aria-label="Colour" className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {BRUSHES.map((b, i) => (
                <button
                  key={b.name}
                  type="button"
                  aria-label={b.name}
                  aria-pressed={brush === i}
                  onClick={() => setBrush(i)}
                  className="h-11 w-11 rounded-full transition-transform hover:scale-110"
                  style={{
                    background: b.swatch,
                    boxShadow: brush === i ? `0 0 0 3px #0B0B0C, 0 0 0 5px #EDEDEF, 0 0 18px ${b.glow}` : 'none',
                  }}
                />
              ))}
              <span className="mx-1 h-6 w-px bg-[#26262B]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => {
                  setEdited(true)
                  setPaint(Array(64).fill(-1))
                }}
                className="min-h-11 rounded-full border border-[#34343A] px-4 font-mono text-[12px] uppercase tracking-[0.12em] text-[#EDEDEF] hover:border-[#EDEDEF]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  setEdited(false)
                  setPaint(HEART)
                }}
                className="min-h-11 rounded-full border border-[#34343A] px-4 font-mono text-[12px] uppercase tracking-[0.12em] text-[#EDEDEF] hover:border-[#EDEDEF]"
              >
                Reset
              </button>
            </div>
          )}
          {heroMode === 'lamp' && (
            <div role="group" aria-label="Lamp effect" className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {LAMP_EFFECTS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={lamp === l.id}
                  onClick={() => pickLamp(l.id)}
                  className="min-h-10 rounded-full border px-4 font-mono text-[12px] uppercase tracking-[0.12em] transition-colors"
                  style={
                    lamp === l.id
                      ? { background: ORANGE, borderColor: ORANGE, color: '#0B0B0C' }
                      : { borderColor: '#34343A', color: '#A3A3AB' }
                  }
                >
                  {l.name}
                </button>
              ))}
            </div>
          )}
          {heroMode === 'focus' && (
            <p role="timer" aria-label="Time left on the focus timer" className="mt-3 font-mono text-[28px] font-medium tabular-nums text-[#EDEDEF]">
              {formatLeft(focusLeft)}
            </p>
          )}
        </div>

        <div className="relative mt-14">
          <PriceLine />
        </div>
        <div className="relative mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-[18px]">
          <a href={CTA.href} className={`${pill} min-h-[52px] px-8 text-[14px]`} style={{ background: ORANGE }}>
            {CTA.label}
          </a>
          <a href="#modes" className="inline-flex min-h-[52px] items-center px-2 text-[14px] font-medium uppercase tracking-[0.1em] text-[#EDEDEF] underline underline-offset-[6px]">
            See what it does
          </a>
        </div>
        {IS_SALES && <p className="relative mt-3 text-[12px] text-[#85858D] sm:text-[13px]">{CHECKOUT_NOTE}</p>}
        {/* One slashed line on desktop; on phones and tablets it breaks into three lines with no stray slashes */}
        <p className={`relative mt-[22px] leading-[1.9] ${mono}`}>
          {(IS_SALES
            ? [[`Ships in ${legal.dispatchWorkingDays} working days`], ['No account', 'No subscription']]
            : [[`Sales open ${salesOpenLabel}`], [shipsFromLine], ['No account', 'No subscription']]
          ).map((group, i) => (
            <span key={group[0]} className="block lg:inline whitespace-nowrap">
              {i > 0 && (
                <span aria-hidden="true" className="hidden lg:inline">
                  &nbsp;&nbsp;/&nbsp;&nbsp;
                </span>
              )}
              {group.join('  /  ')}
            </span>
          ))}
        </p>
      </section>

      {/* Context photos — hidden until their files exist (see data/tile.ts) */}
      <TileRoom photos={photos} />

      <TileDesign chin={chin} onChin={setChin} cells={amberClock(clock)} />

      <TileDay chin={chin} />

      {/* Modes */}
      <section id="modes" className="scroll-mt-[132px] border-t border-[#1E1E22] px-6 py-28 sm:py-32">
        <div className="mx-auto max-w-[1240px]">
          <p className={eyebrow}>Modes</p>
          <h2 className={`mb-12 max-w-[14ch] ${h2}`}>One little screen. Four jobs.</h2>
          <div className="flex flex-wrap items-center gap-12 lg:gap-14">
            <div role="group" aria-label="Choose a mode" className="flex max-w-[300px] flex-[1_1_220px] flex-col gap-1">
              {MODES.map((m) => {
                const on = m.id === mode
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setMode(m.id)}
                    className="flex min-h-14 items-baseline gap-3.5 border-b border-[#1E1E22] bg-transparent py-3 text-left text-[26px] font-semibold uppercase tracking-[0.02em] transition-colors"
                    style={{ color: on ? '#EDEDEF' : '#6E6E76' }}
                  >
                    <span className="font-mono text-[12px]" style={{ color: on ? ORANGE : '#55555C' }}>{m.n}</span>
                    {m.label}
                  </button>
                )
              })}
            </div>
            <div className="flex flex-[1_1_320px] justify-center">
              <div className="w-full max-w-[360px]">
                <TileDevice cells={modeCells} chin={chin} glow={mode === 'lamp' ? 10 : 14} />
              </div>
            </div>
            <div className="min-w-0 flex-[1_1_280px]">
              <p className="mb-[22px] max-w-[30ch] text-[21px] leading-normal text-[#C9C9CF]">{modeText}</p>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {current.points.map((p) => (
                  <li key={p} className="font-mono text-[14px] text-[#A3A3AB]">+ {p}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Details */}
      <section aria-labelledby="feat-h" className="px-6 py-28 sm:py-32">
        <div className="mx-auto max-w-[1240px]">
          <p className={eyebrow}>Details</p>
          <h2 id="feat-h" className={`mb-12 max-w-[15ch] ${h2}`}>Small on the desk. Thoughtful inside.</h2>

          <div className="flex flex-wrap gap-4">
            <TileNight clock={clock} chin={chin} />

            <article className={`${card} flex-[1_1_340px]`}>
              <p className={`mb-3.5 ${mono}`}>Smart home</p>
              <h3 className={`mb-3.5 ${h3}`}>Works with your home.</h3>
              <dl className="m-0 flex flex-col">
                {[
                  ['Alexa', '“Alexa, turn on Tile Focus.” Say Tile, Tile Clock, Tile Lamp or Tile Focus. Needs an Echo on the same WiFi.'],
                ].map(([k, v], i, arr) => (
                  <div key={k} className={`border-t border-[#26262B] pt-3.5 ${i < arr.length - 1 ? 'pb-3.5' : ''}`}>
                    <dt className="text-[15px] font-semibold uppercase tracking-[0.06em]">{k}</dt>
                    <dd className="m-0 mt-1 text-[15px] leading-normal text-[#A3A3AB]">{v}</dd>
                  </div>
                ))}
              </dl>
            </article>

            <article className="box-border flex min-w-0 flex-[1_1_100%] flex-wrap items-end gap-8 rounded-[28px] bg-[#E9EBEE] p-8 sm:p-10 text-[#0B0B0C]">
              <div className="min-w-0 flex-[1_1_280px]">
                <p className="mb-3.5 font-mono text-[12px] uppercase tracking-[0.12em] text-[#55555C]">Privacy</p>
                <h3 className={`m-0 ${h3}`}>No account. No&nbsp;cloud.</h3>
              </div>
              <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-3 text-[17px] leading-normal text-[#33343A]">
                <p className="m-0">Runs on your own WiFi. No sign-up, no subscription.</p>
                <p className="m-0">No internet? Your phone connects to Tile directly.</p>
                <p className="m-0">Any phone browser, or the Tile app for Android.</p>
                <p className="m-0">Bluetooth is used only for setup and turns itself off afterwards.</p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Specs */}
      <section id="specs" aria-labelledby="specs-h" className="scroll-mt-[132px] border-t border-[#1E1E22] px-6 py-28 sm:py-32">
        <div className="mx-auto max-w-[1240px]">
          <p className={eyebrow}>Specs</p>
          <h2 id="specs-h" className={`mb-12 ${h2}`}>The details.</h2>
          <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-x-12">
            {visibleSpecs.map((s) => (
              <div key={s.k} className="flex gap-5 border-t border-[#1E1E22] py-[22px]">
                <dt className={`flex-[0_0_120px] pt-[4px] ${mono}`}>{s.k}</dt>
                <dd className="m-0 text-[18px] leading-[1.45]">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" aria-labelledby="faq-h" className="scroll-mt-[132px] border-t border-[#1E1E22] px-6 py-28 sm:py-32">
        <div className="mx-auto flex max-w-[1240px] flex-wrap gap-12">
          <div className="flex-[1_1_300px]">
            <p className={eyebrow}>Questions</p>
            <h2 id="faq-h" className={h2}>Good to know.</h2>
            <Link
              href="/tile/update"
              className="mt-8 inline-flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.12em] text-[#EDEDEF]"
            >
              Firmware updates <span aria-hidden="true" className="text-[#F0641E]">→</span>
            </Link>
            <br />
            <Link
              href="/tile/start"
              className="mt-4 inline-flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.12em] text-[#EDEDEF]"
            >
              Setup &amp; help <span aria-hidden="true" className="text-[#F0641E]">→</span>
            </Link>
          </div>
          <div className="min-w-0 flex-[2_1_480px]">
            {visibleFaqs.map((f) => (
              <details key={f.q} className="group border-t border-[#1E1E22] py-[22px]">
                <summary className="flex cursor-pointer list-none justify-between gap-4 text-[17px] font-normal leading-[1.6] text-[#EDEDEF] [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span aria-hidden="true" className="font-mono text-[#F0641E] transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className={`mt-3 max-w-[60ch] ${body}`}>
                  {f.a}
                  {f.link && (
                    <>
                      {' '}
                      <Link href={f.link.href} className="text-[#EDEDEF] underline decoration-[#F0641E] underline-offset-4">
                        {f.link.label}
                      </Link>
                    </>
                  )}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {IS_SALES ? (
        <section id="buy" aria-labelledby="buy-h" className="relative scroll-mt-[132px] overflow-hidden border-t border-[#1E1E22] px-6 py-28 sm:py-32 text-center">
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-[40%] h-[420px] w-[900px] -translate-x-1/2"
            style={{ background: 'radial-gradient(ellipse at center, rgba(240,100,30,0.18), transparent 65%)' }}
          />
          <div className="relative mx-auto mb-10 w-full max-w-[200px]">
            <TileDevice cells={drewSomething ? toCells(paint) : amberClock(clock)} chin={chin} glow={10} />
          </div>
          <h2 id="buy-h" className={`relative mb-8 ${h2}`}>Get Tile.</h2>
          <div className="relative mb-9">
            <PriceLine />
          </div>
          <a href={CTA.href} className={`relative ${pill} min-h-[58px] px-11 text-[15px]`} style={{ background: ORANGE }}>
            {CTA.label}
          </a>
          <p className="relative mt-3 text-[12px] text-[#85858D] sm:text-[13px]">{CHECKOUT_NOTE}</p>
        </section>
      ) : (
        <TileWaitlist chin={chin} device={<TileDevice cells={drewSomething ? toCells(paint) : amberClock(clock)} chin={chin} glow={10} />} />
      )}

      {/* Seller & product information (legal disclosures) */}
      <section aria-label="Seller and product information" className="border-t border-[#1E1E22] px-6 py-6">
        <div className="mx-auto max-w-[1240px]">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-[#85858D] [&::-webkit-details-marker]:hidden">
              Seller &amp; product information
              <span aria-hidden="true" className="text-[16px] text-[#F0641E] transition-transform group-open:rotate-45">+</span>
            </summary>
            <dl className="m-0 mt-4 grid grid-cols-1 gap-x-8 gap-y-3 pb-4 text-[14px] leading-[1.6] text-[#A3A3AB] sm:grid-cols-[200px_1fr]">
              {SELLER.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="pt-[2px] font-mono text-[11px] uppercase tracking-[0.12em] text-[#85858D]">{k}</dt>
                  <dd className="m-0 mb-2 sm:mb-0">{v}</dd>
                </div>
              ))}
            </dl>
          </details>
        </div>
      </section>

      {/* Credit strip above the site footer */}
      <section className="border-t border-[#1E1E22] px-6 py-10">
        <div className="mx-auto max-w-[1240px] text-center sm:text-left">
          <Link
            href="/services/engineering#phygital"
            className="inline-flex items-center gap-2 text-[15px] text-[#A3A3AB] transition-colors"
          >
            Designed, engineered and built by Dynamik Design Lab.
            <span aria-hidden="true" className="text-[#F0641E]">→</span>
          </Link>
        </div>
      </section>
    </div>
  )
}
