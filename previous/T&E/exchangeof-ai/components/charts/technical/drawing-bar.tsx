'use client'
/* What the drawing tools put over the plot (spec §3.3.7):

     · the ARMED line — the tool's word and "Click the points. Esc cancels."; on a touch screen a
       chip with "Tap the points." and a 44 px Cancel, because Esc is not the only way out;
     · the MEASURE readout — Δ value and Δ% (<Rate>, derived), the calendar days and the published
       days between the two points, with its × (Clear);
     · the NOTE field — a placed note waits here for its words; Enter keeps it, Esc drops it;
     · the SELECTION bar — the selected drawing's mini-toolbar: width, solid or dotted, ink, extend
       left and right, price labels, lock, hide, delete (and a note's text). A Radix Toolbar: one
       tab stop, arrows inside. It floats top right UNDER the legend (its measured height), never
       over the legend's first row; on a phone it sits above the time axis.
   None of it is a figure: a measure is the difference of two anchors the reader picked, printed
   through <Rate> and never in amber. The bars are neutral fills (`bg-background`, `bg-muted`)
   with the 1 px structural hairline — no shadow, no blur, no coloured edge. */
import { ArrowLeftToLine, ArrowRightToLine, ChevronDown, Eye, EyeOff, Lock, LockOpen, Tag, Trash2, X } from 'lucide-react'
import { Toolbar } from 'radix-ui'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Rate } from '@/components/figure/rate'
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { dec } from '@/domain/decimal'
import type { Drawing } from '@/lib/charts/layout-schema'
import { useWorkspace } from './context'
import { useStore } from './hooks'
import { measureFacts } from './drawings/geometry'
import { EXTENDABLE, LABELLED, TOOL_WORD } from './drawings/tools'
import { Count } from './text'
import { Phrase } from './words'

const barBtn =
  'inline-flex h-7 min-w-7 shrink-0 items-center justify-center gap-1 rounded-sm px-1 text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground aria-pressed:bg-accent-ui aria-pressed:text-accent-ui-foreground max-md:h-11 max-md:min-w-11 [&_svg]:size-3.5'

function Btn({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toolbar.Button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} className={barBtn}>
          {children}
        </Toolbar.Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** A line at the drawing's own width, dotted or solid: what the width and dash controls show. */
function LineGlyph({ w, dash }: { w: 1 | 2 | 3; dash: 'solid' | 'dotted' }) {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden>
      <path d="M1 6h16" stroke="currentColor" strokeWidth={w} strokeDasharray={dash === 'dotted' ? `${w} ${w * 2.5}` : undefined} />
    </svg>
  )
}

/** A note's words, edited in place; kept on Enter or when focus leaves. */
function NoteText({ d }: { d: Extract<Drawing, { kind: 'note' }> }) {
  const { dispatch, t } = useWorkspace()
  const [text, setText] = useState(d.text)
  const keep = () => {
    const v = text.trim()
    if (v && v !== d.text) dispatch({ type: 'updateDrawing', drawing: { ...d, text: v } })
    else setText(d.text)
  }
  return (
    <Input
      aria-label={t('draw.notePlaceholder')}
      data-note-input
      value={text}
      maxLength={280}
      onChange={(e) => setText(e.target.value)}
      onBlur={keep}
      onKeyDown={(e) => {
        if (e.key === 'Enter') keep()
      }}
      className="h-7 w-44 text-caption max-md:h-11"
    />
  )
}

function SelectionBar({ d }: { d: Drawing }) {
  const { dispatch, commands, state, t } = useWorkspace()
  const set = (style: Partial<Drawing['style']>) => dispatch({ type: 'setDrawingStyle', id: d.id, style })
  const word = t(TOOL_WORD[d.kind])
  const locked = !!d.style.locked
  return (
    <Toolbar.Root aria-label={word} data-selection-bar={d.id} className="pointer-events-auto flex items-center gap-0.5 rounded-md border bg-background p-0.5 text-caption">
      <span className="shrink-0 px-1.5 whitespace-nowrap text-muted-foreground">{word}</span>
      {d.kind === 'note' ? <NoteText key={d.text} d={d} /> : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Toolbar.Button type="button" aria-label={t('draw.width')} className={barBtn}>
            <LineGlyph w={d.style.w} dash="solid" />
            <ChevronDown aria-hidden />
          </Toolbar.Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-40">
          <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">{t('draw.width')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={String(d.style.w)} onValueChange={(v) => set({ w: (v === '3' ? 3 : v === '2' ? 2 : 1) as 1 | 2 | 3 })}>
            {([1, 2, 3] as const).map((w) => (
              <DropdownMenuRadioItem key={w} value={String(w)}>
                <LineGlyph w={w} dash="solid" />
                <Count n={w} />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Btn label={t('draw.dotted')} pressed={d.style.dash === 'dotted'} onClick={() => set({ dash: d.style.dash === 'dotted' ? 'solid' : 'dotted' })}>
        <LineGlyph w={2} dash="dotted" />
      </Btn>
      <Btn label={`${t('draw.ink')}: ${t(d.style.ink === 'fg' ? 'draw.inkStrong' : 'draw.inkSoft')}`} onClick={() => set({ ink: d.style.ink === 'fg' ? 'muted' : 'fg' })}>
        <span className={`text-caption ${d.style.ink === 'fg' ? 'text-foreground' : 'text-muted-foreground'}`}>{t(d.style.ink === 'fg' ? 'draw.inkStrong' : 'draw.inkSoft')}</span>
      </Btn>
      {EXTENDABLE.has(d.kind) ? (
        <>
          <Btn label={t('draw.extendLeft')} pressed={!!d.style.extL} onClick={() => set({ extL: !d.style.extL })}>
            <ArrowLeftToLine aria-hidden />
          </Btn>
          <Btn label={t('draw.extendRight')} pressed={!!d.style.extR} onClick={() => set({ extR: !d.style.extR })}>
            <ArrowRightToLine aria-hidden />
          </Btn>
        </>
      ) : null}
      {LABELLED.has(d.kind) ? (
        <Btn label={t('draw.priceLabels')} pressed={!!d.style.labels} onClick={() => set({ labels: !d.style.labels })}>
          <Tag aria-hidden />
        </Btn>
      ) : null}
      <Btn label={t('draw.lockOne')} pressed={locked || state.settings.lockAll} onClick={() => set({ locked: !locked })}>
        {locked ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
      </Btn>
      <Btn label={t('draw.hideOne')} pressed={!!d.style.hidden} onClick={() => dispatch({ type: 'setDrawingHidden', id: d.id, hidden: !d.style.hidden })}>
        {d.style.hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Btn>
      <Btn label={t('draw.delete')} onClick={commands.deleteSelected}>
        <Trash2 aria-hidden />
      </Btn>
    </Toolbar.Root>
  )
}

function NoteField() {
  const { commands, t } = useWorkspace()
  const [text, setText] = useState('')
  return (
    <div data-note-draft className="pointer-events-auto flex items-center gap-1 rounded-md border bg-background p-0.5">
      <Input
        autoFocus
        aria-label={t('draw.notePlaceholder')}
        placeholder={t('draw.notePlaceholder')}
        data-note-input
        value={text}
        maxLength={280}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => (text.trim() ? commands.finishNote(text) : commands.cancelNote())}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commands.finishNote(text)
        }}
        className="h-7 w-56 text-caption max-md:h-11"
      />
    </div>
  )
}

/** Top right of the plot (bottom on a phone): the note field, or the selection's bar. */
export function SelectionOverlay() {
  const { state, noteAt, stores } = useWorkspace()
  const legend = useStore(stores.legend)
  const d = state.selected ? state.drawings.find((x) => x.id === state.selected) : undefined
  if (!noteAt && !d) return null
  return (
    <div
      style={{ '--below-legend': `${legend + 12}px` } as CSSProperties}
      className="pointer-events-none absolute top-[var(--below-legend)] right-[4.5rem] z-[3] flex max-w-[calc(100%-5rem)] justify-end max-md:top-auto max-md:right-2 max-md:bottom-10 max-md:left-2 max-md:max-w-none max-md:justify-start max-md:overflow-x-auto"
    >
      {noteAt ? <NoteField /> : d ? <SelectionBar d={d} /> : null}
    </div>
  )
}

/** The Measure's readout, in words and <Rate>s. */
function MeasureReadout() {
  const { measure, published, props, commands, t } = useWorkspace()
  if (!measure) return null
  const p = props.primary
  const f = measureFacts(measure.a, measure.b, published.map((x) => x.t))
  return (
    <p data-measure className="pointer-events-auto m-0 inline-flex items-center gap-2 rounded-md bg-muted py-0.5 pr-0.5 pl-2 text-caption text-foreground">
      <span>
        <Phrase
          t={t}
          k="measure.readout"
          nodes={{
            change: <Rate v={dec(f.change)} unit={p.unit} decimals={p.decimals} signed />,
            pct: f.pct === null ? '—' : <Rate v={dec(f.pct)} unit="%" decimals={1} signed />,
            days: <Phrase t={t} k={f.days === 1 ? 'measure.daysOne' : 'measure.days'} nodes={{ n: <Count n={f.days} /> }} />,
          }}
        />{' '}
        · <Phrase t={t} k={f.published === 1 ? 'measure.publishedOne' : 'measure.published'} nodes={{ n: <Count n={f.published} /> }} />
      </span>
      <button type="button" aria-label={t('measure.clear')} onClick={commands.clearMeasure} className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground max-md:size-11 [&_svg]:size-3.5">
        <X aria-hidden />
      </button>
    </p>
  )
}

/** The armed tool, in words; on touch, with its Cancel. */
function Armed() {
  const { state, coarse, commands, t } = useWorkspace()
  if (state.tool === null) return null
  const word = t(TOOL_WORD[state.tool])
  if (coarse)
    return (
      <p data-armed={state.tool} className="pointer-events-auto m-0 inline-flex items-center gap-2 rounded-md bg-muted py-0.5 pr-0.5 pl-2 text-caption">
        <span>
          {word} · {t('draw.hintTaps')}
        </span>
        <button type="button" onClick={() => commands.armTool(null)} className="inline-flex h-11 items-center rounded-sm px-3 text-footnote font-medium transition-colors hover:bg-background">
          {t('draw.cancel')}
        </button>
      </p>
    )
  return (
    <p data-armed={state.tool} className="m-0 rounded-sm bg-background px-1 text-caption text-muted-foreground">
      {word} · {t('draw.hintClicks')}
    </p>
  )
}

/** Bottom left of the plot, above the time axis: the armed tool and the measure. */
export function DrawingHints() {
  return (
    <>
      <Armed />
      <MeasureReadout />
    </>
  )
}
