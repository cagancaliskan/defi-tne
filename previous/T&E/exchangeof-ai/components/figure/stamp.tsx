/* <Stamp> — a timestamp as `<time>`: `26 Aug 2026 14:00 UTC`, or the date alone.
   Takes an ISO Z string (or YYYY-MM-DD with `dateOnly`), never a Date. A date is words and
   tabular digits in Geist Sans on a screen; `density="full"` keeps the report's mono (AM-W1-1). */
import { date, dateOnly, stamp } from '@/lib/fmt/fmt-v0'

export function Stamp({ iso, mode = 'stamp', className, density = 'quiet' }: { iso: string; mode?: 'stamp' | 'date' | 'dateOnly'; className?: string; density?: 'quiet' | 'full' }) {
  const text = mode === 'stamp' ? stamp(iso) : mode === 'date' ? date(iso) : dateOnly(iso)
  return (
    <time dateTime={iso} className={`${density === 'full' ? 'font-mono ' : ''}tabular-nums ${className ?? ''}`}>
      {text}
    </time>
  )
}
