/* <VerifyAct> — the form inside verify mode's legal act (W3-L2, 26 Sep 2026; w3-register.md §4.3;
   DESIGN-DIRECTION X1). Rendered to static markup with the action and the locale-aware Link
   stubbed. What it holds:
     · the tick is the house <ActTick> (the stock Checkbox), and `confirm=on` is posted only once
       it is ticked — so nothing is posted as confirmed before the verifier ticks;
     · "Confirm these terms" is never disabled, and Cancel goes back to the record;
     · there is no note field any more (W3-D12). */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/register/commitments', () => ({ verifyCommitmentAction: async () => ({ status: 'idle' }) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ refresh: () => {} }),
}))

const { VerifyAct } = await import('@/components/register/verify-act')

const banner = {
  messages: { commitment_verified: 'Verified.' },
  fallback: 'Something went wrong.',
  refusal: { label: 'Details', rule: 'Rule', audited: 'Recorded.' },
  invalid: { lede: 'Check these fields:', jump: 'Go to the first' },
}

const out = renderToStaticMarkup(
  h(VerifyAct, {
    commitmentId: '11111111-1111-4111-8111-111111111111',
    locale: 'en',
    cancelHref: '/register/commitments/11111111-1111-4111-8111-111111111111',
    labels: { tick: 'I have read this text.', tickFirst: 'Tick the box to sign.', submit: 'Confirm these terms', submitting: 'Working…', cancel: 'Cancel', banner },
  }),
)

describe('VerifyAct: the tick, the one button, the way back', () => {
  it('the tick is the stock checkbox with its words; confirm is not posted before it is ticked', () => {
    expect(out).toContain('role="checkbox"')
    expect(out).toContain('data-testid="confirm-terms"')
    expect(out).toContain('I have read this text.')
    expect(out).not.toMatch(/name="confirm"/)
    // "Tick the box to sign." appears only after an unticked press.
    expect(out).not.toContain('Tick the box to sign.')
  })

  it('posts the commitment and a fresh idempotency key; Confirm is never disabled; Cancel goes to the record', () => {
    expect(out).toMatch(/name="commitmentId" value="11111111-1111-4111-8111-111111111111"/)
    expect(out).toMatch(/name="idempotencyKey" value="[0-9a-f-]{36}"/)
    expect(out).toMatch(/<button[^>]*type="submit"[^>]*>Confirm these terms<\/button>/)
    expect(out).not.toMatch(/<button[^>]*type="submit"[^>]*disabled/)
    expect(out).toContain('href="/register/commitments/11111111-1111-4111-8111-111111111111"')
  })

  it('has no note field (W3-D12)', () => {
    expect(out).not.toMatch(/<textarea|confirmNote/)
  })
})
