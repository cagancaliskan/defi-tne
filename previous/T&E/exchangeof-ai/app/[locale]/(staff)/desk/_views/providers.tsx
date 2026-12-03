/* Desk › Providers, its two views (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.3; BUILD-SPEC-W3-7
   §8.3, V8, V16). "Who at each provider can consent, and what does each provider allow?"

     Providers                 Provider · How it takes part · Price · People
                               (the desk's; the row opens the provider sheet)
     People who can consent    Person · Provider · May consent to · State
                               (the desk's, and the second-person confirmers': desk_lead, compliance)

   A PROVIDER IS A WORD (V8). No identity dot, no icon beside a name: A6's "● Microsoft Azure" is not
   built. A provider the desk has nothing on — no instrument rule, nobody who can consent, no contact,
   not never-listed (the gateways, the manual upload) — is not a row.

   THE SECOND PERSON SEES WHAT THEY CONFIRM (V16). An unconfirmed row carries "Confirm…", never for
   the person who added it; it opens a confirm that names where the letters go, flags an address off
   the provider's own domains, and opens the evidence through the audited download
   (components/desk/authority-row.tsx). A confirmed row carries "⋯ › Deactivate…" for the seats that
   keep the register. The state and the row's one act share the State cell, as the design draws it.

   Server components. None opens a session or reads the URL. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { AuthorityConfirm, PersonMore } from '@/components/desk/authority-row'
import { DeskTable, type DeskColumn, type DeskRow } from '@/components/desk/desk-table'
import { deskFigureLabels, deskTableLabels } from '@/components/desk/table-labels'
import { pageOf } from '@/components/desk/views'
import { StateChip } from '@/components/figure/state-chip'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { providerList } from '@/lib/queries/desk/providers'
import { authorities, instrumentRules, type AuthorityRow } from '@/lib/queries/desk/reference'
import { routes } from '@/lib/routes'
import { instrumentLabel, providerLabel } from '@/lib/ui/labels'
import { sheetFormLabels } from '@/components/desk/sheet-frame'

export type ProvidersView = 'providers' | 'people'

/** One provider as a row: its words, and how many people can consent for it. */
export type ProviderRow = { provider: string; depths: string[]; priceModes: string[]; people: number }

/** The providers the desk has something on, in the enum's order. */
export async function providerRows(session: AppSession): Promise<ProviderRow[]> {
  const [list, rules, people] = await Promise.all([providerList(session), instrumentRules(session), authorities(session)])
  const rows: ProviderRow[] = []
  for (const p of list) {
    const own = rules.filter((r) => r.provider === p.provider)
    const onFile = people.filter((a) => a.provider === p.provider && a.active)
    if (own.length === 0 && onFile.length === 0 && p.contactCount === 0 && !p.neverListed) continue
    rows.push({
      provider: p.provider,
      depths: [...new Set(own.map((r) => r.integrationDepth))],
      priceModes: [...new Set(own.map((r) => r.priceMode))],
      people: onFile.filter((a) => a.verifiedAt !== null).length,
    })
  }
  return rows
}

export async function ProvidersTable({ rows, here, page }: { rows: ProviderRow[]; here: string; page: number }) {
  const [t, rt, labels, figureLabels] = await Promise.all([getTranslations('desk'), getTranslations(), deskTableLabels(), deskFigureLabels()])
  if (rows.length === 0) return <EmptyState sentence={t('providers.empty')} />
  const now = clock().iso()
  const { shown, pagination } = pageOf(rows, page, here)
  const word = (group: 'integrationDepth' | 'priceMode', code: string) => (t.has(`states.${group}.${code}` as never) ? t(`states.${group}.${code}` as never) : code)
  const words = (group: 'integrationDepth' | 'priceMode', codes: string[]) => (codes.length === 0 ? '—' : codes.map((c) => word(group, c)).join(' · '))

  const columns: DeskColumn[] = [
    { id: 'provider', header: t('providers.col.provider'), width: '22ch', clip: true },
    { id: 'takesPart', header: t('providers.col.takesPart'), width: '34ch', clip: true },
    { id: 'price', header: t('providers.col.price'), width: '34ch', clip: true },
    { id: 'people', header: t('providers.col.people'), unit: 'count', decimals: 0, width: '10ch' },
  ]
  const deskRows: DeskRow[] = shown.map((r) => {
    const href = routes.desk.provider(r.provider)
    const name = providerLabel(rt, r.provider)
    return {
      key: r.provider,
      href,
      cells: {
        provider: (
          <InlineLink href={href} arrow={false} data-row-link="" data-code={r.provider}>
            {name}
          </InlineLink>
        ),
        takesPart: words('integrationDepth', r.depths),
        price: words('priceMode', r.priceModes),
        people: { value: String(r.people), unit: 'count', decimals: 0, observedAt: now, quality: 'measured', sourceKind: 'derived', method: '#consent' },
      },
      mobile: { title: name, meta: words('integrationDepth', r.depths) },
    }
  })
  return (
    <DeskTable
      where="desk:providers:list"
      columns={columns}
      rows={deskRows}
      caption={{ observedAt: now }}
      labels={labels}
      figureLabels={figureLabels}
      stackBelow="sm"
      regionLabel={t('providers.views.providers')}
      pagination={pagination}
    />
  )
}

/** The words of a person's reach: the one instrument they may consent to, or all of them. */
export function scopeOf(rt: Awaited<ReturnType<typeof getTranslations>>, t: Awaited<ReturnType<typeof getTranslations>>, a: Pick<AuthorityRow, 'instrument'>): string {
  return a.instrument ? instrumentLabel(rt, a.instrument) : t('providers.people.allInstruments')
}

export async function PeopleTable({
  session,
  locale,
  may,
  here,
  page,
}: {
  session: AppSession
  locale: string
  may: (p: Permission) => boolean
  here: string
  page: number
}) {
  const [t, rt, x, labels, form] = await Promise.all([getTranslations('desk'), getTranslations(), getTranslations('transfers'), deskTableLabels(), sheetFormLabels()])
  const people = (await authorities(session)).filter((a) => a.active)
  if (people.length === 0) return <EmptyState sentence={t('authorities.empty')} />
  const { shown, pagination } = pageOf(people, page, here)
  const mayConfirm = may('desk.authority.confirm')
  const mayWrite = may('desk.authority.write')

  const chip = (a: AuthorityRow) =>
    a.verifiedAt ? (
      <StateChip code="confirmed" gloss={t('providers.people.confirmed')} tone="done" />
    ) : (
      <StateChip code="needs_second_person" gloss={t('providers.people.needsSecond')} tone="progress" />
    )

  /* The row's one act: Confirm… for someone else's unconfirmed entry, ⋯ for a confirmed one. */
  const act = (a: AuthorityRow) => {
    const provider = providerLabel(rt, a.provider)
    if (!a.verifiedAt) {
      if (!mayConfirm || a.createdBy === session.userId) return null
      return (
        <AuthorityConfirm
          authorityId={a.id}
          fingerprint={a.fingerprint}
          needsEvidence={!a.hasChannelEvidence}
          letterTo={a.email ? t('providers.people.letterTo', { email: a.email }) : null}
          domainUnknown={a.domainKnown === false ? t('providers.people.domainUnknown', { provider }) : null}
          evidenceHref={a.hasChannelEvidence ? `/${locale}${routes.desk.authorityEvidence(a.id)}` : null}
          labels={{
            ...form,
            trigger: t('providers.people.confirm'),
            title: t('providers.people.confirmTitle', { person: a.personName, provider }),
            consequence: t('providers.people.confirmConsequence'),
            submit: t('providers.people.confirmSubmit'),
            evidence: t('providers.people.evidence'),
            channelEvidence: t('authorities.channelEvidence'),
          }}
        />
      )
    }
    if (!mayWrite) return null
    return (
      <PersonMore
        authorityId={a.id}
        labels={{
          ...form,
          more: x('sheet.fold.more'),
          deactivate: t('providers.people.deactivate'),
          submit: t('authorities.deactivate'),
          confirmTitle: t('confirm.deactivateTitle'),
          confirmConsequence: t('confirm.deactivateConsequence'),
        }}
      />
    )
  }

  const columns: DeskColumn[] = [
    { id: 'person', header: t('providers.col.person'), width: '24ch', clip: true },
    { id: 'provider', header: t('providers.col.provider'), width: '20ch', clip: true },
    { id: 'scope', header: t('providers.col.scope'), width: '26ch', clip: true },
    { id: 'state', header: t('providers.col.state'), width: '40ch' },
  ]
  const rows: DeskRow[] = shown.map((a) => {
    const action = act(a)
    const state = (
      <span className="flex flex-wrap items-start gap-2">
        {chip(a)}
        {action}
      </span>
    )
    return {
      key: a.id,
      cells: {
        person: <span title={a.role ?? undefined}>{a.personName}</span>,
        provider: <span title={a.provider}>{providerLabel(rt, a.provider)}</span>,
        scope: scopeOf(rt, t, a),
        state,
      },
      mobile: { title: a.personName, chip: state, meta: `${providerLabel(rt, a.provider)} · ${scopeOf(rt, t, a)}` },
    }
  })
  return (
    <div data-people="">
      <DeskTable
        where="desk:providers:people"
        columns={columns}
        rows={rows}
        caption={{ observedAt: clock().iso() }}
        labels={labels}
        stackBelow="sm"
        regionLabel={t('providers.views.people')}
        pagination={pagination}
      />
    </div>
  )
}
