/* <QualityChip> — PRD §2.4 data quality as glyph + code, with completeness when known.
   The quality code is an enum and is not translated; the caller may pass a gloss. */
import { pct } from '@/lib/fmt/fmt-v0'
import { QUALITY_GLYPH, type DataQuality } from '@/lib/fmt/figure'

export function QualityChip({ quality, completeness, gloss, className }: { quality: DataQuality; completeness?: number; gloss?: string; className?: string }) {
  return (
    <span className={`inline-flex items-baseline gap-1 text-caption text-muted-foreground ${className ?? ''}`}>
      <span aria-hidden>{QUALITY_GLYPH[quality]}</span>
      <span>{quality}</span>
      {gloss && <span>· {gloss}</span>}
      {completeness !== undefined && <span>· {pct(String(completeness * 100), 0)}</span>}
    </span>
  )
}
