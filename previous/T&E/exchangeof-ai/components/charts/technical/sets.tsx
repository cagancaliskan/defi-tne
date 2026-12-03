'use client'
/* Indicators › Saved sets (spec §3.3.6, Appendix D's "Templates"): the indicators on this chart,
   saved under a name, to put back on any series later. Kept on this device per viewer
   (layout-store.ts, `te-chart:v1:<viewerKey>:sets`, zod on read), at most 20 sets of at most 6
   indicators; saving under a name that exists replaces that set. Applying a set REPLACES the
   chart's indicators, in the set's order, as one undo step; what does not fit beside the compared
   series and the panes already open is left out, and the dialog says which limit. */
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { labelOf } from '@/domain/indicators'
import { LAYOUT_LIMITS } from '@/lib/charts/layout-schema'
import { useWorkspace } from './context'
import { Count } from './text'
import { IndicatorText, Phrase } from './words'

export function SavedSets() {
  const { state, sets, setsStatus, commands, t } = useWorkspace()
  const [name, setName] = useState('')
  const canSave = state.indicators.length > 0 && name.trim().length > 0
  return (
    <div data-saved-sets className="flex flex-col gap-3 text-footnote">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!canSave) return
          commands.saveSet(name)
          setName('')
        }}
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-caption text-muted-foreground">{t('indicators.setName')}</span>
          <Input value={name} maxLength={LAYOUT_LIMITS.setNameChars} onChange={(e) => setName(e.target.value)} className="h-8 max-md:h-11" />
        </label>
        <Button type="submit" variant="outline" size="sm" disabled={!canSave} className="max-md:h-11">
          {t('indicators.saveSet')}
        </Button>
      </form>
      {setsStatus === 'limit' ? (
        <p role="status" className="m-0 rounded-md bg-muted px-3 py-2">
          <Phrase t={t} k="indicators.setsLimit" nodes={{ n: <Count n={LAYOUT_LIMITS.sets} /> }} />
        </p>
      ) : null}
      {sets.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {sets.map((s, i) => (
            <li key={s.name} data-set={s.name} className={`flex items-center gap-2 py-1.5 ${i > 0 ? 'border-t border-border' : ''}`}>
              <span className="flex min-w-0 flex-1 flex-col">
                {/* The reader's own name for the set: words, not a figure. */}
                <span data-allow-digits className="truncate font-medium">
                  {s.name}
                </span>
                <span className="truncate text-caption text-muted-foreground">
                  {s.indicators.map((x, j) => (
                    <span key={j}>
                      {j > 0 ? ' · ' : null}
                      <IndicatorText parts={labelOf(x.kind, x.params as never, state.interval)} t={t} />
                    </span>
                  ))}
                </span>
              </span>
              <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => commands.applySet(s.name)}>
                {t('indicators.apply')}
              </Button>
              <button
                type="button"
                aria-label={`${t('indicators.remove')}: ${s.name}`}
                onClick={() => commands.deleteSet(s.name)}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:size-11 [&_svg]:size-3.5"
              >
                <Trash2 aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-muted-foreground">{t('indicators.setsEmpty')}</p>
      )}
      <p className="m-0 text-caption text-muted-foreground">{setsStatus === 'unavailable' ? t('states.noStorage') : setsStatus === 'tooLarge' ? t('states.storageFull') : t('indicators.setsDeviceOnly')}</p>
    </div>
  )
}
