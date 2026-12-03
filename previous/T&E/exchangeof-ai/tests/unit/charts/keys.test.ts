/* Spec §3.3.10 / §8.1 — the keyboard guard (components/charts/technical/keys.ts), critique 2 E2,
   WCAG 2.1.4: no chart command fires from an input, a textarea, a select, [contenteditable] or a
   control that owns its keys (radio, tab, menuitem, option, slider); arrows, Home/End, PageUp/Down
   and ± only on the plot slider; ⇧←/⇧→ extend Measure only while Measure is armed, else pan;
   Alt-letters match `code` (macOS turns Alt+T into "†"); nothing fires while an IME composes. */
import { describe, expect, it } from 'vitest'
import { commandFor, isGuarded, shortcutText, type KeyLike, type KeyTarget } from '@/components/charts/technical/keys'
import { notOffered } from '@/components/charts/technical/not-offered'

const key = (k: Partial<KeyLike>): KeyLike => ({ key: '', code: '', altKey: false, shiftKey: false, metaKey: false, ctrlKey: false, isComposing: false, ...k })
const on = (t: Partial<KeyTarget>): KeyTarget => ({ tagName: 'DIV', role: null, isContentEditable: false, isPlotSlider: false, ...t })
const slider = on({ role: 'slider', isPlotSlider: true })
const button = on({ tagName: 'BUTTON' })
const idle = { measureArmed: false }

describe('the plot slider owns the navigation keys', () => {
  it('steps, ends, pages and zooms on the slider only', () => {
    expect(commandFor(key({ key: 'ArrowLeft' }), slider, idle)).toBe('stepBack')
    expect(commandFor(key({ key: 'ArrowRight' }), slider, idle)).toBe('stepForward')
    expect(commandFor(key({ key: 'Home' }), slider, idle)).toBe('home')
    expect(commandFor(key({ key: 'End' }), slider, idle)).toBe('end')
    expect(commandFor(key({ key: 'PageUp' }), slider, idle)).toBe('pageBack')
    expect(commandFor(key({ key: 'PageDown' }), slider, idle)).toBe('pageForward')
    expect(commandFor(key({ key: '+' }), slider, idle)).toBe('zoomIn')
    expect(commandFor(key({ key: '-' }), slider, idle)).toBe('zoomOut')
    for (const k of ['ArrowLeft', 'Home', 'PageUp', '+']) expect(commandFor(key({ key: k }), button, idle)).toBeNull()
  })

  it('⇧←/⇧→ pan, and extend Measure only while Measure is armed (critique 1 E3)', () => {
    expect(commandFor(key({ key: 'ArrowLeft', shiftKey: true }), slider, idle)).toBe('panBack')
    expect(commandFor(key({ key: 'ArrowRight', shiftKey: true }), slider, idle)).toBe('panForward')
    expect(commandFor(key({ key: 'ArrowLeft', shiftKey: true }), slider, { measureArmed: true })).toBe('measureBack')
    expect(commandFor(key({ key: 'ArrowRight', shiftKey: true }), slider, { measureArmed: true })).toBe('measureForward')
  })
})

describe('the guard: typing never fires a chart command', () => {
  const guarded: KeyTarget[] = [
    on({ tagName: 'INPUT' }),
    on({ tagName: 'textarea' }),
    on({ tagName: 'SELECT' }),
    on({ isContentEditable: true }),
    ...['radio', 'tab', 'menuitem', 'option', 'slider'].map((role) => on({ tagName: 'BUTTON', role })),
  ]

  it('`/`, Delete, Backspace, ⌘Z and Alt-letters do nothing from a guarded target', () => {
    for (const t of guarded) {
      expect(isGuarded(t)).toBe(true)
      for (const k of [key({ key: '/' }), key({ key: 'Delete' }), key({ key: 'Backspace' }), key({ code: 'KeyZ', key: 'z', metaKey: true }), key({ code: 'KeyR', key: '®', altKey: true }), key({ code: 'KeyT', key: '†', altKey: true })]) {
        expect(commandFor(k, t, idle), `${t.tagName}/${t.role} ${k.key}`).toBeNull()
      }
    }
  })

  it('the same keys act from a plain control inside the workspace', () => {
    expect(commandFor(key({ key: '/' }), button, idle)).toBe('indicators')
    expect(commandFor(key({ key: 'Delete' }), button, idle)).toBe('deleteSelected')
    expect(commandFor(key({ key: 'Backspace' }), button, idle)).toBe('deleteSelected')
    expect(commandFor(key({ code: 'KeyZ', key: 'z', metaKey: true }), button, idle)).toBe('undo')
    expect(commandFor(key({ code: 'KeyZ', key: 'z', ctrlKey: true, shiftKey: true }), button, idle)).toBe('redo')
    expect(commandFor(key({ code: 'KeyR', key: '®', altKey: true }), button, idle)).toBe('resetView')
  })

  it('Alt-letters match the physical key (`code`), not the character macOS produces', () => {
    expect(commandFor(key({ code: 'KeyT', key: '†', altKey: true }), button, idle)).toEqual({ tool: 'trend' })
    expect(commandFor(key({ code: 'KeyH', key: '˙', altKey: true }), button, idle)).toEqual({ tool: 'hline' })
    expect(commandFor(key({ code: 'KeyM', key: 'µ', altKey: true }), button, idle)).toEqual({ tool: 'measure' })
    expect(commandFor(key({ code: 'KeyQ', key: 'œ', altKey: true }), button, idle)).toBeNull()
  })

  it('nothing fires while an IME is composing; Escape always reaches the workspace', () => {
    expect(commandFor(key({ key: '/', isComposing: true }), button, idle)).toBeNull()
    expect(commandFor(key({ key: 'ArrowLeft', isComposing: true }), slider, idle)).toBeNull()
    expect(commandFor(key({ key: 'Escape' }), on({ tagName: 'INPUT' }), idle)).toBe('escape')
    expect(commandFor(key({ key: 'Escape' }), slider, idle)).toBe('escape')
  })
})

describe('placing a drawing without a pointer (WCAG 2.1.1)', () => {
  it('Enter on the slider places the armed tool\'s next point; with nothing armed, and anywhere else, it is the browser\'s', () => {
    expect(commandFor(key({ key: 'Enter' }), slider, { measureArmed: false, toolArmed: true })).toBe('place')
    expect(commandFor(key({ key: 'Enter' }), slider, { measureArmed: true })).toBe('place')
    expect(commandFor(key({ key: 'Enter' }), slider, idle)).toBeNull()
    expect(commandFor(key({ key: 'Enter' }), button, { measureArmed: false, toolArmed: true })).toBeNull()
    expect(commandFor(key({ key: 'Enter', metaKey: true }), slider, { measureArmed: false, toolArmed: true })).toBeNull()
  })

  it('a shortcut is written ⌥ on a Mac and Alt elsewhere; the key it names is the same', () => {
    expect(shortcutText('Alt+T', true)).toBe('⌥T')
    expect(shortcutText('Alt+T', false)).toBe('Alt+T')
    expect(shortcutText('/', true)).toBe('/')
  })
})

describe('what Technical does not offer is named, not silently missing (§3.3.6, critique 2 B8)', () => {
  it('matches the names people search by', () => {
    expect(notOffered('vwap')).toBe('VWAP')
    expect(notOffered('VOL')).toBe('Volume')
    expect(notOffered('volume weighted')).toBe('VWAP')
    expect(notOffered('stoch')).toBe('Stochastic')
    expect(notOffered('Ichimoku')).toBe('Ichimoku')
    expect(notOffered('parabolic sar')).toBe('Parabolic SAR')
    expect(notOffered('atr')).toBe('ATR')
  })

  it('leaves what we offer, and a stray keystroke, alone', () => {
    for (const q of ['', 'ma', 'rsi', 'moving average', 'macd', 'bollinger', 'ema']) expect(notOffered(q), q).toBeNull()
  })
})
