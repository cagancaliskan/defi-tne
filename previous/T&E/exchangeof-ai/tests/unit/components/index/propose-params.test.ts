/* Propose a change… over Index › Rules (Round 4 · Part 2 · FIX, S38, 12 Oct 2026; e2e/budgets.ts — the
   flow template: one filled act, nothing sticky past the first screen, no codes on screen):

     · every number of the parameter blob is a field with a WORD (`methodParamSpecs`): `r_out`,
       `base_weight`, `n_tx` ride on the field as `data-code` / `title`, never as its text — the
       Rules page's fact rows the same (`methodParamItems`, `data-code` on the row);
     · the fields sit in closed folds, one per group, and post the SAME `params` JSON the action
       always took: the version in force with the edited numbers written in, every other key carried
       over (a share is edited as a percentage and written back as the fraction);
     · the act is docked: <IndexActionForm docked> gives its form an id and its submit `form=`.
   Rendered with `createElement` — vitest.config.ts collects `*.test.ts` only. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, push: () => {}, refresh: () => {} }),
  usePathname: () => '/index/rules',
}))
vi.mock('next-intl', () => ({ useLocale: () => 'en', useTranslations: () => (k: string) => k }))

const { methodParamSpecs, methodParamItems, paramLabel, paramFieldLabel, PARAM_GROUPS, BILLING_CLASSES } = await import('@/components/index/method-params')
const { MethodParamsFields, assembleParams, drawParam, parseParam } = await import('@/components/index/method-params-fields')
const { IndexActionForm } = await import('@/components/index/action-form')

import en from '@/messages/en/index.json'
import tr from '@/messages/tr/index.json'

/* The methodology in force, as db/migrations/0014 seeds it. */
const PARAMS = {
  dtok: {
    base_weight: {
      input_uncached: 1.0, input_cache_write_5m: 1.25, input_cache_write_1h: 2.0, input_cache_read: 0.1, output_visible: 1.0, output_reasoning: 1.0,
      embedding_input: 0.05, image_input: 0, audio_second: 0, tool_call_metered: 0, container_hour: 0,
    },
    r_out: { G1: 5.0, G2: 5.0, G3: 4.0, G4: 3.0 },
    rho: 4.0,
    batch_multiplier: 0.5,
    long_context_multiplier: 2.0,
  },
  thresholds: { n_tx: 5, n_pairs: 3, max_pair_share: 0.4, max_contributor_share: 0.3 },
  outlier_band: 0.3,
  outlier_band_provenance: 'EST',
  revision_hours: 48,
  consultation_days: 60,
  version_note: 'ref-v0 — seeded by migration 0014',
}

const lookup = (messages: Record<string, unknown>) => (key: string): string => {
  const v = key.split('.').reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined), messages)
  if (typeof v !== 'string') throw new Error(`missing message index.${key}`)
  return v
}

const groupsFor = (label: (k: string) => string) => {
  const specs = methodParamSpecs(PARAMS)
  return PARAM_GROUPS.map((g) => ({
    name: g,
    summary: label(`methodology.group.${g}`),
    fields: specs.filter((s) => s.group === g).map((s) => ({ id: `p-${s.code.replace(/[^A-Za-z0-9]+/g, '-')}`, path: s.path, code: s.code, label: paramFieldLabel(s, label), value: drawParam(s.value, s.percent), percent: s.percent })),
  })).filter((g) => g.fields.length > 0)
}

/** The text a reader sees: tags and attribute values removed. */
const visibleText = (html: string) => html.replace(/<[^>]*>/g, ' ')
const CODE = /\b[a-z][a-z0-9]*_[a-z0-9_]+\b/

describe('the parameters, as words', () => {
  it('names every seeded number once, each with a word in both locales', () => {
    const specs = methodParamSpecs(PARAMS)
    expect(specs.map((s) => s.code)).toContain('dtok.r_out.G1')
    expect(specs.filter((s) => s.group === 'weights')).toHaveLength(BILLING_CLASSES.length)
    // Strings are carried, never edited.
    expect(specs.map((s) => s.code)).not.toContain('version_note')
    for (const messages of [en, tr]) {
      const label = lookup(messages as Record<string, unknown>)
      for (const s of specs) {
        const word = paramLabel(s, label)
        expect(word, s.code).not.toMatch(CODE)
      }
      for (const g of PARAM_GROUPS) expect(label(`methodology.group.${g}`)).not.toMatch(CODE)
    }
  })

  it('the Rules page rows read words; the key rides on the row as data-code', () => {
    const items = methodParamItems({ version: 'ref-v0', params: PARAMS, effectiveFrom: '2026-01-01T00:00:00Z', consultationDays: 60 } as never, lookup(en as Record<string, unknown>), {})
    for (const item of items) {
      expect(typeof item.label, 'a label is a word, not a <code>').toBe('string')
      expect(item.label as string).not.toMatch(CODE)
    }
    expect(items.some((i) => i.attrs?.['data-code'] === 'dtok.r_out.G1')).toBe(true)
    expect(items.find((i) => i.attrs?.['data-code'] === 'dtok.r_out.G1')?.label).toBe('Output ratio · G1')
  })
})

describe('the fields', () => {
  const html = renderToStaticMarkup(
    h(MethodParamsFields, { base: PARAMS, groups: groupsFor(lookup(en as Record<string, unknown>)), labels: { heading: 'Parameters', hint: 'Every value starts as it is in force.', notANumber: 'Not a number.' } }),
  )

  it('no code is drawn as text: r_out lives in data-code and title only', () => {
    expect(visibleText(html)).not.toMatch(CODE)
    expect(html).toContain('data-code="dtok.r_out.G1"')
    expect(html).toContain('title="dtok.r_out.G1"')
  })

  it('every group is a closed fold, and no field is named (only the assembled params post)', () => {
    const folds = html.match(/<details[^>]*data-fold="params-[^"]+"[^>]*>/g) ?? []
    expect(folds).toHaveLength(PARAM_GROUPS.length)
    for (const f of folds) expect(f).not.toMatch(/\sopen(=""|\s|>)/)
    const named = (html.match(/<input[^>]*\sname="([^"]+)"/g) ?? []).map((t) => /name="([^"]+)"/.exec(t)?.[1])
    expect(named).toEqual(['params'])
  })

  it('posts the version in force unchanged until a number is edited', () => {
    const json = /name="params" value="([^"]*)"/.exec(html)?.[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    expect(JSON.parse(json ?? 'null')).toEqual(PARAMS)
  })

  it('an edit writes its number in, a share as the fraction, and keeps every other key', () => {
    const groups = groupsFor(lookup(en as Record<string, unknown>))
    const id = (code: string) => groups.flatMap((g) => g.fields).find((f) => f.code === code)!.id
    const out = assembleParams(PARAMS, groups, { [id('dtok.r_out.G1')]: '6', [id('thresholds.max_pair_share')]: '35', [id('dtok.rho')]: 'four' }) as typeof PARAMS
    expect(out.dtok.r_out.G1).toBe(6)
    expect(out.thresholds.max_pair_share).toBe(0.35)
    expect(out.dtok.rho, 'not a number: the value in force stays').toBe(4)
    expect(out.version_note).toBe(PARAMS.version_note)
    expect(out.outlier_band_provenance).toBe('EST')
    expect(PARAMS.dtok.r_out.G1, 'the base is never mutated').toBe(5)
  })

  it('every share and every period names its unit in the field label, in both locales', () => {
    for (const messages of [en, tr]) {
      const label = lookup(messages as Record<string, unknown>)
      const specs = methodParamSpecs({ ...PARAMS, assessment_window_days: 30 })
      for (const s of specs.filter((x) => x.percent)) expect(paramFieldLabel(s, label), s.code).toContain(' · %')
      const days = specs.filter((x) => x.code === 'consultation_days' || x.code === 'assessment_window_days')
      expect(days).toHaveLength(2)
      for (const s of days) expect(paramFieldLabel(s, label), s.code).toMatch(/ · (days|gün)$/)
      // a field that is not a share or a period keeps its plain word
      expect(paramFieldLabel(specs.find((x) => x.code === 'dtok.rho')!, label)).toBe(paramLabel(specs.find((x) => x.code === 'dtok.rho')!, label))
    }
  })

  it('the Turkish value in force is drawn with a comma, as the Rules page prints it', () => {
    expect(drawParam(1.25, false, 'tr')).toBe('1,25')
    expect(drawParam(0.05, false, 'tr')).toBe('0,05')
    expect(drawParam(0.125, true, 'tr')).toBe('12,5')
    expect(drawParam(0.4, true, 'tr')).toBe('40')
    expect(drawParam(1.25, false, 'en')).toBe('1.25')
    expect(parseParam(drawParam(1.25, false, 'tr'), false)).toBe(1.25)
  })

  it('a field that is not a number marks its control so the submit can refuse; a good one does not', () => {
    const groups = groupsFor(lookup(en as Record<string, unknown>))
    const labels = { heading: 'Parameters', hint: 'h', notANumber: 'Not a number.' }
    const bad = groups.map((g) => ({ ...g, fields: g.fields.map((f) => (f.code === 'dtok.rho' ? { ...f, value: 'four' } : f)) }))
    expect(renderToStaticMarkup(h(MethodParamsFields, { base: PARAMS, groups: bad, labels }))).toMatch(/<input[^>]*data-blocks-submit=""[^>]*data-code="dtok\.rho"|<input[^>]*data-code="dtok\.rho"[^>]*data-blocks-submit=""/)
    expect(html).not.toContain('data-blocks-submit')
  })

  it('draws a share as a percentage without float noise, and reads a comma decimal', () => {
    expect(drawParam(0.3, true)).toBe('30')
    expect(drawParam(0.4, true)).toBe('40')
    expect(parseParam('1,25', false)).toBe(1.25)
    expect(parseParam('', false)).toBeNull()
    expect(parseParam('1e3', false)).toBeNull()
  })
})

describe('the docked act', () => {
  it('<IndexActionForm docked> ids its form and its one filled submit names it', () => {
    const html = renderToStaticMarkup(
      h(IndexActionForm, {
        id: 'propose',
        action: async () => ({ status: 'idle' }) as never,
        fields: [{ kind: 'text', name: 'version', label: 'New version', required: true }],
        labels: { submit: 'Propose to oversight', submitting: '…', done: 'Done', fallback: 'Refused', refusal: { label: 'Details', rule: 'Rule', audited: 'Audited' }, refusals: {} },
        size: 'default',
        docked: true,
      }),
    )
    expect(html).toMatch(/<form[^>]*\sid="index-form-propose"/)
    const button = /<button[^>]*type="submit"[^>]*>/.exec(html)?.[0] ?? ''
    expect(button).toContain('form="index-form-propose"')
    expect(button).toContain('data-variant="default"')
  })

  it('without docked the form carries no id (one id may repeat down a page of rows)', () => {
    const html = renderToStaticMarkup(
      h(IndexActionForm, {
        id: 'accept-x',
        action: async () => ({ status: 'idle' }) as never,
        labels: { submit: 'Accept', submitting: '…', done: 'Done', fallback: 'Refused', refusal: { label: 'Details', rule: 'Rule', audited: 'Audited' }, refusals: {} },
      }),
    )
    expect(html).not.toMatch(/<form[^>]*\sid=/)
    expect(html).not.toMatch(/\sform="/)
  })
})
