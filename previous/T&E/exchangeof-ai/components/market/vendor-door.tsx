/* A vendor door as a button (Round 4 · Part 3 · Stage A, lane L3b; ADR-0017 §3 decision 2; lib/routes.ts "THE VENDOR
   DOORS"). `/go/<purpose>` is a route handler that answers 303 to the vendor's own page, so the door is a PLAIN anchor —
   one top-level navigation, the resolver runs once. The client router's <Link> would first fetch it as RSC (a
   prefetch would even open a processor session nobody asked for) and then GET it a second time (the same reason
   app/[locale]/(customer)/settings/_sheets/verify.tsx draws its "Continue verification" as an anchor).

   The href is the locale-prefixed path (`goDoorHref`), built on the server. A stock shadcn Button, asChild. */
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { getPathname } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { goHref, type VendorPurpose } from '@/lib/routes'

/** The locale-prefixed `/go/<purpose>` path for a plain anchor. */
export function goDoorHref(locale: Locale, purpose: VendorPurpose, id?: string | null): string {
  return getPathname({ locale, href: goHref(purpose, id ?? null) })
}

export function VendorDoor({
  href,
  purpose,
  children,
  size = 'sm',
  variant = 'outline',
}: {
  href: string
  purpose: VendorPurpose
  children: ReactNode
  size?: 'sm' | 'default'
  variant?: 'default' | 'outline'
}) {
  return (
    <Button asChild size={size} variant={variant}>
      <a href={href} data-go={purpose}>
        {children}
      </a>
    </Button>
  )
}
