'use client'
/* Objects (spec §3.3.8): the reader's own drawings, each with its kind word and where it sits, and
   select, lock, hide and delete. A drawing is a reader's mark, not a stored value: a level prints
   through <Rate>, never as a published figure, and a note's text is a React text node (never
   markup).

   KEYBOARD. Each row's name is a button: Tab to it (or click it) and the drawing is selected (its
   bar appears over the plot; Esc deselects), and while it has focus the arrow keys move it — one
   published day left or right, one price step at the column's precision up or down — and
   Delete or Backspace removes it (the workspace's guard lets both through from a button). A
   locked drawing does not move. The selected row is a solid fill. Nothing drawn → one muted
   line, the device note. */
import { Eye, EyeOff, Lock, LockOpen, Trash2 } from 'lucide-react'
import { useId, type KeyboardEvent } from 'react'
import { Rate } from '@/components/figure/rate'
import { dec } from '@/domain/decimal'
import type { Drawing } from '@/lib/charts/layout-schema'
import { useWorkspace } from '../context'
import { dayOf, TOOL_WORD } from '../drawings/tools'
import { Day } from '../text'
import { PanelHeading } from './facts'

const btn = 'inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:text-foreground max-md:size-11 [&_svg]:size-3.5'

function Where({ d }: { d: Drawing }) {
  const { props } = useWorkspace()
  const p = props.primary
  if (d.kind === 'hline') return <Rate v={dec(d.p)} unit={p.unit} decimals={p.decimals} />
  // The reader's own words, not a figure: the digit gate lets them through as what they are.
  if (d.kind === 'note') return <span data-allow-digits className="truncate">{d.text}</span>
  const day = dayOf(d)
  return day ? <Day t={day} /> : null
}

export function Objects() {
  const { state, dispatch, commands, t } = useWorkspace()
  const hint = useId()
  const onKey = (d: Drawing) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
    const m = move[e.key]
    if (!m || e.altKey || e.metaKey || e.ctrlKey) return
    e.preventDefault()
    if (state.selected !== d.id) dispatch({ type: 'select', id: d.id })
    commands.nudge(d.id, m[0], m[1])
  }
  return (
    <div data-panel="objects" className="flex flex-col gap-2">
      <PanelHeading>{t('panel.objects')}</PanelHeading>
      {state.drawings.length ? (
        <>
          <span id={hint} className="sr-only">
            {t('draw.moveHint')}
          </span>
          <ul className="m-0 flex list-none flex-col p-0 text-footnote">
            {state.drawings.map((d, i) => {
              const hidden = !!d.style.hidden
              const locked = !!d.style.locked
              const word = t(TOOL_WORD[d.kind])
              const selected = state.selected === d.id
              return (
                <li key={d.id} data-drawing={d.id} data-focus-row className={`flex items-center gap-1 py-1 ${i > 0 ? 'border-t border-border' : ''}`}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-describedby={hint}
                    data-drawing-select={d.id}
                    data-focus-key="select"
                    onFocus={() => dispatch({ type: 'select', id: d.id })}
                    onClick={() => dispatch({ type: 'select', id: d.id })}
                    onKeyDown={onKey(d)}
                    className="flex min-h-7 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-foreground aria-pressed:bg-accent-ui aria-pressed:text-accent-ui-foreground max-md:min-h-11"
                  >
                    <span className={`shrink-0 whitespace-nowrap ${hidden ? 'text-muted-foreground' : ''}`}>{word}</span>
                    <span className="min-w-0 truncate text-muted-foreground">
                      <Where d={d} />
                    </span>
                  </button>
                  <button type="button" data-focus-key="lock" className={btn} aria-pressed={locked} aria-label={`${t('draw.lockOne')}: ${word}`} onClick={() => dispatch({ type: 'setDrawingStyle', id: d.id, style: { locked: !locked } })}>
                    {locked ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
                  </button>
                  <button type="button" data-focus-key="hide" className={btn} aria-pressed={hidden} aria-label={`${t('draw.hideOne')}: ${word}`} onClick={() => dispatch({ type: 'setDrawingHidden', id: d.id, hidden: !hidden })}>
                    {hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                  </button>
                  <button type="button" data-focus-key="delete" className={btn} aria-label={`${t('draw.delete')}: ${word}`} onClick={() => dispatch({ type: 'removeDrawing', id: d.id })}>
                    <Trash2 aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      ) : null}
      <p className="m-0 text-caption text-muted-foreground">{t('draw.deviceOnly')}</p>
    </div>
  )
}
