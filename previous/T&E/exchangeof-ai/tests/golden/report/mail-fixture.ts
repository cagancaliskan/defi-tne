/* Sample variables for every mail template, pre-formatted the way fmt-v0 would. */
import enAuth from '@/messages/en/auth.json'
import trAuth from '@/messages/tr/auth.json'

export const SAMPLE: Record<string, string> = {
  name: 'Ada', company: 'Northwind Systems Inc', inviteUrl: 'https://app.local/invite/x', reason: 'domain not verified', inviterName: 'Grace', orgName: 'Northwind Systems Inc', role: 'finops',
  resetUrl: 'https://app.local/reset/x', verifyUrl: 'https://app.local/verify/x', expiresAt: '28 Sep 2026 09:00 UTC', tier: 'T2', outcome: 'approved', nextStep: 'none', provider: 'anthropic', accountName: 'Anthropic — Northwind org', rotatedAt: '1 Mar 2026 09:00 UTC',
  commitment: 'Azure OpenAI PTU reservation', value: '$22,510', observedAt: '14 Sep 2026 09:00 UTC', lockDate: '17 Sep 2026', endsOn: '31 Jan 2027', bucket: 'cliff-90', workload: 'Azure OpenAI PTU reservation',
  model: 'claude-sonnet-4-5', oldValue: '$2.00/M', newValue: '$3.00/M', effectiveFrom: '1 Sep 2026', lastSuccessAt: '12 Sep 2026 09:00 UTC', servedProvider: 'openrouter', periodStart: '7 Sep 2026', periodEnd: '13 Sep 2026',
  headline: '$1,650,000', decile: '—', month: '2026-08', band: '2.0%', sliceRef: 'SL-1', buyerName: 'Lakeshore Analytics', sellerName: 'Northwind Systems Inc', instrument: 'azure_ptu', units: '40 PTU', documentName: 'schedule.pdf',
  providerName: 'Microsoft Azure', consentedAt: '15 Sep 2026 09:00 UTC', rfqRef: 'RFQ-1', validUntil: '17 Sep 2026 09:00 UTC', collectedAt: '15 Sep 2026 09:00 UTC', paidAt: '16 Sep 2026 09:00 UTC', invoiceNumber: 'TE-US-100001',
  currency: 'USD', dueAt: '30 Sep 2026', kind: 'payout_account_change', subjectRef: 'tenant:x', requestedBy: 'officer-ceo', approvedBy: 'officer-fin', scope: 'settlement_run', haltedAt: '14 Sep 2026 09:00 UTC',
  whatItMeans: 'No settlement runs until the halt is lifted.', reportName: 'Monthly report', url: 'https://app.local/r/x', revokedAt: '15 Sep 2026 09:00 UTC',
  // security.* (SECURITY-R1 SEC-034): `time` is a fmt-v0 stamp, the rest are names and an address.
  time: '24 Sep 2026 09:00 UTC', device: 'Chrome, macOS', memberEmail: 'grace@northwind.example', memberName: 'Grace Hopper',
  actorName: 'Lin Chen', supportReason: 'Support ticket about the payout page',
  // audit.anchor (SECURITY-R1 SEC-032): a fmt-v0 count and the sha256 of every chain head.
  chains: '31', digest: '9f2c4e7a1b3d5f60718293a4b5c6d7e8f9012a3b4c5d6e7f8091a2b3c4d5e6f7',
  // The heads the digest covers, one per line (fix round, verifier 3 #3).
  heads: '00000000-0000-0000-0000-000000000000 412 3b1f0c9d8e7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c\n0f1e2d3c-4b5a-4968-8776-655443322110 97 7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d',
  // Wave 2 (C0): the giver of an authority and the authority's name as the page words it.
  byName: 'Dana Whitfield', authority: 'Can sign for the company',
  // Round 3 · Stage 6 (plan Parts 4d, 5a): the desk's invitation to a /contact sender.
  signupUrl: 'https://app.local/signup',
  // Round 4 · Part 2 (W0 · C0b): the prices email (a subscriber has no name), two-step recovery and
  // consent by carve-out. `audience` is what the transfer mails branch on: 'company' reads the `other`
  // branch, and mail.test.ts renders the 'personal' one on its own.
  confirmUrl: 'https://app.local/subscribe/x', unsubscribeUrl: 'https://app.local/unsubscribe/x', weekOf: '5 Oct 2026',
  doneAt: '27 Sep 2026 09:00 UTC', cancelUrl: 'https://app.local/mfa/cancel/x', signedOn: '2 Sep 2026', audience: 'company',
}

/* Where the one shared sample reads wrong in a template, that template's own words, per locale.
   `lead.received` fills `{kind}` with the receipt word the action sends (lib/actions/public/
   leads.ts KIND_WORDS, messages auth.contact.receiptKind) — not the four-eyes `kind` above. */
const SAMPLE_FOR: Readonly<Record<string, Readonly<Record<'en' | 'tr', Readonly<Record<string, string>>>>>> = {
  'lead.received': { en: { kind: enAuth.contact.receiptKind.contact }, tr: { kind: trAuth.contact.receiptKind.contact } },
  /* `prices.weekly`: one line per published series — "<series> · <value> · <kind word> · <as-of date>"
     (lib/jobs/prices-digest.ts builds them through lib/fmt) — and the link to the public prices page. */
  'prices.weekly': {
    en: {
      url: 'https://app.local/series',
      seriesLines: 'Compute, up to three months · $2.14 per million tokens · transacted · 3 Oct 2026 UTC\nCompute, over twelve months · $1.87 per million tokens · assessment · 3 Oct 2026 UTC',
    },
    tr: {
      url: 'https://app.local/series',
      weekOf: '5 Eki 2026',
      seriesLines: 'Hesaplama, üç aya kadar · milyon belirteç başına $2.14 · gerçekleşmiş · 3 Eki 2026 UTC\nHesaplama, on iki aydan uzun · milyon belirteç başına $1.87 · değerlendirme · 3 Eki 2026 UTC',
    },
  },
}

/** The sample value of `name` for template `id` in `locale`: its own word first, else SAMPLE. */
export function sampleOf(id: string, locale: 'en' | 'tr', name: string): string {
  return SAMPLE_FOR[id]?.[locale]?.[name] ?? SAMPLE[name] ?? name
}
