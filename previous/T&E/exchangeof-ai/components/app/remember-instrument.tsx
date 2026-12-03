'use client'
/* <RememberInstrument> — the workspace remembers the reader's instrument (plan v4.1 §1.1
   "Instrument selector"; URL model: `?i=` → this cookie → most of my open items → first
   rule).

   Renders nothing. When the instrument on screen changes it writes the `te-market` cookie
   in exactly the shape lib/market-cookie.ts accepts (`i:<code>` — writeMarketCookie), with
   the attributes components/theme-switch.tsx uses for its own preference: the whole site,
   a year, `samesite=lax`. The next bare /market opens where the reader left off.

   No fetch, no timer, no state: an effect that runs when `instrument` changes. A value that
   is not an instrument code is not written — the server would ignore it anyway
   (readMarketCookie validates against the board), and a cookie is not a place to put
   garbage. */
import { useEffect } from 'react'

import { INSTRUMENT_KIND, type InstrumentKind } from '@/domain/enums'
import { MARKET_COOKIE, writeMarketCookie } from '@/lib/market-cookie'

function isInstrumentKind(v: string): v is InstrumentKind {
  return (INSTRUMENT_KIND as readonly string[]).includes(v)
}

export function RememberInstrument({ instrument }: { instrument: string }): null {
  useEffect(() => {
    if (!isInstrumentKind(instrument)) return
    document.cookie = `${MARKET_COOKIE}=${writeMarketCookie(instrument)}; path=/; max-age=31536000; samesite=lax`
  }, [instrument])
  return null
}
