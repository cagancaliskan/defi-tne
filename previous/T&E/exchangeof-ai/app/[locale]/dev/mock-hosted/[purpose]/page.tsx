/* THE MOCK HOSTED PAGES — dev, the e2e run and a staging walkthrough on an explicit mock; 404 in production and
   whenever the adapter behind the purpose is real (lib/vendor-nav/mock-hosted.ts). Round 4 · Part 3 · Stage A, lane
   L1; ADR-0017 §3 decision 2.

   Each stands in for a vendor's OWN page — the processor's payee onboarding and card form, a bank's 3-D Secure step,
   the identity vendor's verification and video check — so dev and the journeys follow the same round trip the real
   vendor makes: an anchor to `/go/<purpose>` → 303 here → the person finishes or cancels → 303 to `/back/<purpose>`.
   The form posts to ./complete (same origin, so `form-action 'self'` holds), which acts the vendor's part on the mock's
   own state (adapters/mock/hosted.ts) and sends the person back. Plain English, like a vendor page: it is not the
   product's own copy, and it is exempt from the page census (dev/**).

   Input-keyed, as every mock: the card's last four digits decide what the processor does (adapters/mock/rules.ts —
   the Stripe test cards' convention), and the case's verdict was decided when it was opened. */
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getPathname } from '@/i18n/navigation'
import { defaultLocale, locales, type Locale } from '@/i18n/routing'
import { mockHostedCompleteHref, type VendorPurpose } from '@/lib/routes'
import { mockHostedAllowed } from '@/lib/vendor-nav/mock-hosted'

export const dynamic = 'force-dynamic'

const TITLE: Readonly<Record<VendorPurpose, { title: string; lead: string }>> = {
  verify: { title: 'Identity check', lead: 'Stand-in for the identity vendor’s verification page. The verdict was decided when the case was opened.' },
  liveness: { title: 'Video check', lead: 'Stand-in for the identity vendor’s video check.' },
  'payout-account': { title: 'Payout account', lead: 'Stand-in for the payment processor’s onboarding page, where the payee names the bank account it is paid into.' },
  'payment-method': { title: 'Add a payment method', lead: 'Stand-in for the payment processor’s card form. The last four digits decide what the processor does.' },
  'payment-action': { title: 'Confirm the payment', lead: 'Stand-in for the bank’s own confirmation step (3-D Secure).' },
}

function one(v: string | string[] | undefined): string | null {
  return typeof v === 'string' ? v : null
}

export default async function MockHostedPage({ params, searchParams }: { params: Promise<{ locale: string; purpose: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, purpose } = await params
  setRequestLocale(locale)
  if (!mockHostedAllowed(purpose)) notFound()
  const q = await searchParams
  const ref = one(q.ref)
  if (!ref) notFound()
  const back = one(q.return) ?? ''
  const copy = TITLE[purpose]
  // Lane L3b: the processor's page pre-fills what the app sent it (the payee's legal name and country), as a real one does.
  const { hostedDefaults } = await import('@/adapters/mock/hosted')
  const prefill = await hostedDefaults(purpose, ref)

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4 text-foreground" data-mock-hosted={purpose}>
      <Card className="w-full max-w-md">
        <form method="post" action={getPathname({ locale: (locales as readonly string[]).includes(locale) ? (locale as Locale) : defaultLocale, href: mockHostedCompleteHref(purpose) })}>
          <CardHeader>
            <CardTitle className="text-title">{copy.title}</CardTitle>
            <CardDescription className="text-body">{copy.lead}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 py-4">
            <input type="hidden" name="ref" value={ref} />
            <input type="hidden" name="return" value={back} />
            {purpose === 'payout-account' ? (
              <>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="holderName">Account holder</Label>
                  <Input id="holderName" name="holderName" defaultValue={prefill.holderName ?? 'Account holder'} data-mock-holder />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="last4">Last four digits of the account</Label>
                  <Input id="last4" name="last4" inputMode="numeric" pattern="[0-9]{4}" defaultValue="6789" />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="country">Country of the bank</Label>
                  <Input id="country" name="country" defaultValue={prefill.country ?? 'US'} maxLength={2} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bankName">Bank</Label>
                  <Input id="bankName" name="bankName" defaultValue="Mock Bank" />
                </div>
              </>
            ) : null}
            {purpose === 'payment-method' ? (
              <>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="last4">Last four digits</Label>
                  <Input id="last4" name="last4" inputMode="numeric" pattern="[0-9]{4}" defaultValue="4242" data-mock-last4 />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="kind">Kind</Label>
                  <select id="kind" name="kind" defaultValue="card" className="h-9 rounded-lg border bg-background px-3 text-body">
                    <option value="card">Card</option>
                    <option value="bank_debit">Bank debit</option>
                  </select>
                </div>
              </>
            ) : null}
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <Button type="submit" name="outcome" value="complete" data-mock-hosted-complete>
              Finish
            </Button>
            {purpose === 'payment-action' ? (
              <Button type="submit" name="outcome" value="fail" variant="outline" data-mock-hosted-fail>
                Fail the check
              </Button>
            ) : null}
            <Button type="submit" name="outcome" value="cancel" variant="ghost" data-mock-hosted-cancel>
              Cancel
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  )
}
