'use client'
/* Compare (spec §3.3.5, Appendix D's ⊕): up to three series beside the primary.

   The list is `comparable` — the series the SERVER says this reader may read (barrier-filtered,
   §7.3) — less the primary and those already on the chart. Picking one changes the URL's `cmp`
   through the router: the server re-checks the code and sends its payload, so the browser never
   invents a series it was not given. Each compared series is drawn in its provider's identity hue
   (a dot beside its code here, never an edge) with a line style by the order it was added, and
   its code as a direct end label.

   Show as: Overlay, Spread (A − B) or Ratio (A ÷ B) — house Chips in a named group, the current
   one a solid fill. Spread and Ratio need the first compared series in the primary's unit and
   currency; otherwise the sentence says so and the two chips are not drawn. The price pane holds
   three additions (compared series and price-pane indicators together): when it is full the list
   names what is there and asks to remove one first. */
import { CirclePlus, X } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { IdentityMark } from '@/components/app/identity'
import { Chip } from '@/components/app/toolbar'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { CHART_LIMITS, COMPARE_MODES } from '@/lib/charts/types'
import { useWorkspace } from './context'
import { barButton } from './controls'
import { Count } from './text'
import { Names, Phrase } from './words'

const MODE_WORD = { overlay: 'compare.overlay', spread: 'compare.spread', ratio: 'compare.ratio' } as const

/** The picker and the compared list; a popover from md up, a bottom sheet below. */
function CompareBody() {
  const { props, state, model, facts, dispatch, commands, t } = useWorkspace()
  const on = props.compare
  const others = props.comparable.filter((c) => c.code !== props.primary.code && !props.view.compare.includes(c.code))
  const priceIndicators = model.indicators.filter((i) => i.pane === 'price')
  const full = on.length >= CHART_LIMITS.compare
  const paneFull = priceIndicators.length + on.length >= CHART_LIMITS.priceAdditions
  return (
    <div data-compare>
        {on.length ? (
          <section className="flex flex-col gap-2 border-b p-3 text-footnote">
            <h3 className="m-0 text-caption font-medium text-muted-foreground">{t('indicators.onChart')}</h3>
            <ul className="m-0 flex list-none flex-col p-0">
              {on.map((c) => (
                <li key={c.code} data-compared={c.code} data-focus-row className="flex items-center gap-2 py-1">
                  <IdentityMark instrument={c.instrument} />
                  <span className="font-mono text-caption">{c.code}</span>
                  <span className="min-w-0 truncate text-muted-foreground">{c.name}</span>
                  <button
                    type="button"
                    data-focus-key="remove"
                    aria-label={`${t('indicators.remove')}: ${c.code}`}
                    onClick={() => commands.removeCompare(c.code)}
                    className="ml-auto inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:size-11 [&_svg]:size-3.5"
                  >
                    <X aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <div role="group" aria-label={t('compare.mode')} className="flex flex-col gap-1.5">
              <span className="text-caption text-muted-foreground">{t('compare.mode')}</span>
              {facts.spreadAllowed ? (
                <div className="flex flex-wrap gap-1.5">
                  {COMPARE_MODES.map((m) => (
                    <Chip key={m} pressed={state.compareMode === m} onClick={() => dispatch({ type: 'setCompareMode', value: m })}>
                      {t(MODE_WORD[m])}
                    </Chip>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-caption text-muted-foreground">{t('compare.needsSameUnit')}</p>
              )}
              {state.compareMode !== 'overlay' ? <p className="m-0 text-caption text-muted-foreground">{t('compare.commonDays')}</p> : null}
            </div>
          </section>
        ) : null}
        {full ? (
          <p className="m-0 p-3 text-footnote">
            <Phrase t={t} k="compare.limit" nodes={{ n: <Count n={CHART_LIMITS.compare} /> }} />
          </p>
        ) : paneFull ? (
          <p role="status" className="m-0 p-3 text-footnote">
            <Phrase t={t} k="indicators.limit" nodes={{ n: <Count n={CHART_LIMITS.priceAdditions} />, names: <Names parts={priceIndicators.map((i) => i.parts)} codes={on.map((c) => c.code)} t={t} /> }} />
          </p>
        ) : (
          <Command>
            <CommandInput placeholder={t('compare.search')} />
            <CommandList>
              {/* Nothing typed matches, or there is nothing left to add: two different answers. */}
              <CommandEmpty>{others.length ? t('indicators.none') : t('compare.none')}</CommandEmpty>
              {others.length ? (
                <CommandGroup heading={t('compare.add')}>
                  {others.map((c) => (
                    <CommandItem key={c.code} value={`${c.code} ${c.name}`} data-compare-item={c.code} onSelect={() => commands.addCompare(c.code)}>
                      <IdentityMark instrument={c.instrument} />
                      <span className="font-mono text-caption">{c.code}</span>
                      <span className="truncate text-muted-foreground">{c.name}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
            </CommandList>
          </Command>
        )}
    </div>
  )
}

export function CompareButton() {
  const { t } = useWorkspace()
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Toolbar.Button type="button" className={`${barButton} max-md:hidden`} aria-label={t('compare.add')} data-compare-open>
          <CirclePlus aria-hidden />
          <span className="max-xl:sr-only">{t('compare.add')}</span>
        </Toolbar.Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <CompareBody />
      </PopoverContent>
    </Popover>
  )
}

/** Below 768 (⋯ › Compare): the same, as a bottom sheet. */
export function CompareSheet() {
  const { ui, focus, t } = useWorkspace()
  return (
    <Sheet open={ui.compareOpen} onOpenChange={ui.setCompareOpen}>
      <SheetContent side="bottom" onCloseAutoFocus={focus.restore} onFocus={focus.track} className="max-h-[85svh] overflow-y-auto md:hidden">
        <SheetHeader className="pb-0">
          <SheetTitle>{t('compare.add')}</SheetTitle>
          <SheetDescription className="sr-only">{t('compare.search')}</SheetDescription>
        </SheetHeader>
        <div className="px-1 pb-4">
          <CompareBody />
        </div>
      </SheetContent>
    </Sheet>
  )
}
