'use client'
/* Indicators (spec §3.3.6; TR "Göstergeler"): a stock Dialog holding a stock Command.
     · the search box (`/` opens the dialog with it focused);
     · "On this chart": each active indicator with Settings, Hide and Remove;
     · a Radix Tabs list — Calculated · More data · Saved sets — whose selected tab is a FILL
       (never the stock underline, never a ToggleGroup);
     · on Calculated only (the tab they are about), the mean-of-means sentence and the closing
       line: Enter adds, Esc closes.
   A search for something we do not offer (VWAP, Volume, OBV, MFI, ATR, Stochastic, ADX,
   Parabolic SAR, Ichimoku) says why — one value is published per day, and there is no volume —
   with a link to how the value is made (critique 2 B8). On the index fixing the dialog says once
   that each published day is already an average (`ind.meanOfMeans`), unless the range holds more
   than one methodology version, when "a {days}-day average" would be false for part of it (C8).
   Below 768 the dialog is a full-height bottom Sheet. It has no trigger of its own (the top bar,
   `/`, ⋯ open it), so on close it hands focus back to what opened it (workspace.tsx). A toggle
   keeps its name and says its state with `aria-pressed`. */
import { Eye, EyeOff, Settings2, X } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { useState, type ReactNode } from 'react'
import { InlineLink } from '@/components/app/inline-link'
import { Chip } from '@/components/app/toolbar'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { INDICATORS, INDICATOR_CODES, INDICATOR_KINDS, labelOf, type IndicatorKind, type IndicatorRef } from '@/domain/indicators'
import { inWindow, rangeWindow } from '@/lib/charts/shape'
import { useWorkspace } from './context'
import { IndicatorSettings } from './indicator-settings'
import { notOffered } from './not-offered'
import { Count } from './text'
import { IndicatorText, Phrase, indicatorName } from './words'
import { SavedSets } from './sets'
import { NoticeWords } from './plot'
import { useTranslations } from 'next-intl'

const btn = 'inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:size-11 [&_svg]:size-3.5'
const tabCls =
  'inline-flex h-8 items-center rounded-md px-2.5 text-footnote text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground data-[state=active]:bg-accent-ui data-[state=active]:text-accent-ui-foreground max-md:h-11'

function OnChart() {
  const { state, model, dispatch, t } = useWorkspace()
  if (!state.indicators.length) return null
  return (
    <section className="flex flex-col gap-1">
      <h3 className="m-0 text-caption font-medium text-muted-foreground">{t('indicators.onChart')}</h3>
      <ul className="m-0 flex list-none flex-col p-0 text-footnote">
        {state.indicators.map((spec) => {
          const parts = model.indicators.find((i) => i.spec.uid === spec.uid)?.parts ?? labelOf(spec.kind, spec.params as never, state.interval)
          const name = indicatorName(parts, t)
          const hidden = !spec.visible
          return (
            <li key={spec.uid} data-on-chart={spec.uid} data-focus-row className="flex items-center gap-2 py-1">
              <span className={hidden ? 'text-muted-foreground' : ''}>
                <IndicatorText parts={parts} t={t} />
              </span>
              <span className="ml-auto flex items-center">
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" data-focus-key="settings" className={btn} aria-label={`${t('indicators.settings')}: ${name}`}>
                      <Settings2 aria-hidden />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72">
                    <IndicatorSettings spec={spec} />
                  </PopoverContent>
                </Popover>
                <button type="button" data-focus-key="hide" className={btn} aria-pressed={hidden} aria-label={`${t('indicators.hide')}: ${name}`} onClick={() => dispatch({ type: 'setIndicatorVisible', uid: spec.uid, visible: hidden })}>
                  {hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </button>
                <button type="button" data-focus-key="remove" className={btn} aria-label={`${t('indicators.remove')}: ${name}`} onClick={() => dispatch({ type: 'removeIndicator', uid: spec.uid })}>
                  <X aria-hidden />
                </button>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The limit notice, in words, where the reader just tried to add (plot.tsx `NoticeWords`: what
 *  fills the price pane is named). It speaks for the refused step only: the next change clears it
 *  (state.ts `commit`), so a removal never leaves "Remove one first" standing. */
function LimitNotice() {
  const { notice } = useWorkspace()
  if (!notice || (notice.key !== 'indicators.limit' && notice.key !== 'indicators.panesLimit')) return null
  return (
    <p role="status" className="m-0 rounded-md bg-muted px-3 py-2 text-footnote">
      <NoticeWords notice={notice} />
    </p>
  )
}

type Tab = 'calculated' | 'more' | 'sets'

/** More data (spec §3.3.6): each row only when its payload was sent. The list rate is a posted
 *  step, drawn in foreground at half strength; All <provider> transfers per week is counted per
 *  week, so it is drawn at the Week interval (turning it on elsewhere switches to Week). */
function MoreData() {
  const { props, state, dispatch, t } = useWorkspace()
  const tc = useTranslations('common')
  const rows: { key: 'listRate' | 'activity'; word: string; note?: string }[] = []
  if (props.listRate) rows.push({ key: 'listRate', word: t('ind.listRate') })
  if (props.activity) rows.push({ key: 'activity', word: t('ind.activity', { provider: tc(`provider.${props.activity.provider}`) }), note: state.interval !== 'week' ? t('ind.activityWeekOnly') : undefined })
  return (
    <ul className="m-0 flex list-none flex-col p-0 text-footnote">
      {rows.map((r) => (
        <li key={r.key} data-more-data={r.key} className="flex items-center justify-between gap-2 py-1.5">
          <span className="flex flex-col">
            <span>{r.word}</span>
            {r.note ? <span className="text-caption text-muted-foreground">{r.note}</span> : null}
          </span>
          <Chip pressed={state.overlays[r.key]} onClick={() => dispatch({ type: 'setOverlay', key: r.key, on: !state.overlays[r.key] })}>
            {t('indicators.show')}
          </Chip>
        </li>
      ))}
    </ul>
  )
}

function Body() {
  const { props, state, dispatch, focus, t } = useWorkspace()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('calculated')
  const missing = notOffered(query)
  const add = (kind: IndicatorKind) => {
    dispatch({ type: 'addIndicator', ref: { kind, params: { ...INDICATORS[kind].defaults } } as IndicatorRef })
  }
  // The mean-of-means sentence: only on the index fixing, and only while the range holds one
  // methodology version (its window length is that version's).
  const p = props.primary
  const first = p.points[0]?.t ?? props.today
  const versions = new Set(inWindow(p.points, rangeWindow(state.baseRange, props.today, first)).map((x) => x.mv))
  const mv = versions.size === 1 ? [...versions][0]! : null
  const days = mv !== null ? p.windowDaysByVersion[mv] : undefined
  const hasMore = !!props.listRate || !!props.activity
  return (
    <div className="flex flex-col gap-3" onFocus={focus.track}>
      <OnChart />
      <LimitNotice />
      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex flex-col gap-2">
        <Tabs.List aria-label={t('indicators.open')} className="flex gap-1">
          <Tabs.Trigger value="calculated" className={tabCls}>
            {t('indicators.calculated')}
          </Tabs.Trigger>
          {hasMore ? (
            <Tabs.Trigger value="more" className={tabCls}>
              {t('indicators.moreData')}
            </Tabs.Trigger>
          ) : null}
          <Tabs.Trigger value="sets" className={tabCls}>
            {t('indicators.sets')}
          </Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="calculated" className="flex flex-col gap-3 outline-none">
          <Command className="rounded-lg border shadow-none">
            <CommandInput autoFocus placeholder={t('indicators.search')} value={query} onValueChange={setQuery} />
            {missing ? (
              <p data-not-offered className="m-0 flex flex-col gap-1.5 px-3 py-2.5 text-footnote">
                <span>{t('indicators.notOffered', { name: missing })}</span>
                <span>
                  <InlineLink native href={`${props.methodHref}${props.primary.method}`} arrow="↗">
                    {t('indicators.notOfferedLink')}
                  </InlineLink>
                </span>
              </p>
            ) : null}
            <CommandList>
              {missing ? null : <CommandEmpty>{t('indicators.none')}</CommandEmpty>}
              <CommandGroup heading={t('indicators.calculated')}>
                {INDICATOR_KINDS.filter((kind) => kind !== 'corr' || props.compare.length > 0).map((kind) => (
                  <CommandItem
                    key={kind}
                    value={`${kind} ${INDICATOR_CODES[kind]} ${t(`ind.${kind}`)}`}
                    onSelect={() => add(kind)}
                  >
                    <IndicatorText parts={labelOf(kind, INDICATORS[kind].defaults as never, state.interval)} t={t} />
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
          {days !== undefined ? (
            <p className="m-0 text-caption text-muted-foreground">
              <Phrase t={t} k="ind.meanOfMeans" nodes={{ days: <Count n={days} /> }} />
            </p>
          ) : null}
          <p className="m-0 flex items-center gap-1 text-caption text-muted-foreground">
            <Keys text={t('indicators.keys')} />
          </p>
        </Tabs.Content>
        {hasMore ? (
          <Tabs.Content value="more" className="outline-none">
            <MoreData />
          </Tabs.Content>
        ) : null}
        <Tabs.Content value="sets" className="outline-none">
          <SavedSets />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}

/** "Enter adds · Esc closes", with the two key names in <Kbd>. */
function Keys({ text }: { text: string }): ReactNode {
  return text.split(/(Enter|Esc)/).map((part, i) => (part === 'Enter' || part === 'Esc' ? <Kbd key={i}>{part}</Kbd> : <span key={i}>{part}</span>))
}

export function IndicatorsDialog({ open, onOpenChange, phone }: { open: boolean; onOpenChange: (open: boolean) => void; phone: boolean }) {
  const { focus, t } = useWorkspace()
  if (phone) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" onCloseAutoFocus={focus.restore} className="overflow-y-auto data-[side=bottom]:h-[92svh]">
          <SheetHeader className="pb-0">
            <SheetTitle>{t('indicators.open')}</SheetTitle>
            <SheetDescription className="sr-only">{t('indicators.search')}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            <Body />
          </div>
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" onCloseAutoFocus={focus.restore}>
        <DialogHeader>
          <DialogTitle>{t('indicators.open')}</DialogTitle>
          <DialogDescription className="sr-only">{t('indicators.search')}</DialogDescription>
        </DialogHeader>
        <Body />
      </DialogContent>
    </Dialog>
  )
}
