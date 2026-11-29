import { codAsk, codDetail, codLink, legal, paymentLine, waHref } from '@/data/legal'

// The two payment sentences used on the policy pages: Razorpay prepaid, and COD arranged on WhatsApp.
export default function PaymentTerms({ linkClass }: { linkClass?: string }) {
  return (
    <>
      {paymentLine}
      {legal.codAvailable && (
        <>
          {' '}
          {codAsk}{' '}
          <a className={linkClass} href={`${waHref(legal.phone)}?text=${encodeURIComponent('Cash on Delivery for Tile')}`}>
            {codLink}
          </a>{' '}
          — {codDetail}
        </>
      )}
    </>
  )
}
