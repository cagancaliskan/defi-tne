/* The buyer's steps before a buy, as bodies two doors share (Round 3 · Stage 5, lane B).

   Each step was — and still is — its own Server Action: `acceptNda` (nda.ts) and the own-use pledge (`signAcknowledgementAction`, lib/actions/
   onboarding/acknowledgements.ts, kind `mirror_intermediation_ban`). The "Before you buy" sheet is
   ONE submit (`buyAction`, ./buy.ts) that takes the missing ones in order and then lifts the offer,
   so the bodies live here and both doors call them: the step writes exactly what its own action
   writes, in its OWN transaction, with its OWN audit row (the action name it always had, plus
   `via` when the Buy sheet ran it) and its own version record (the NDA's `version`, the pledge's
   `version`). A refusal later in the submit therefore never undoes an earlier step.

   NOT a `"use server"` module: it exports helpers a form must never be able to post to. Every
   permission and personal-text check stays with the caller, which asserts the step's own verb
   before calling (`acknowledgement.sign` + `quote.accept`, `nda.accept`).

   ROUND 4 · PART 3 (lane L3b): the payment method is no longer a step this body takes. It used to
   insert four typed digits and a brand under a reference the app minted, and ask the MOCK's rules
   (`instrumentVerifies`) whether "the processor" would verify them. A method now exists only because
   the processor holds it: the Buy sheet's card step is a hop to the processor's own page
   (`/go/payment-method?id=<offer>`) and back, and the return records what the processor says
   (lib/payments/method.ts). */
import { acknowledgementVersionFor } from '@/components/auth/acknowledgement-versions'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { asStaff } from '@/lib/queries/auth/sql'
import { bindingTextKey } from '@/lib/auth/personal-texts'
import { asBuyerTenant, raw, rows } from '@/lib/queries/market-buyer/sql'
import { ndaVersionFor } from './constants'

export type StepAudit = (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>

/** The door that ran a step, written on its audit row (`via`); absent for the step's own action. */
export type Via = 'market_buyer.buy'

const viaMeta = (via: Via | undefined): Record<string, string> => (via ? { via } : {})

/** Accept the confidentiality agreement at the NDA version in force for the account's kind —
 *  the body of `acceptNda`. Append-only (0017; 0023 grants the buyer INSERT and no UPDATE): the
 *  first acceptance of a version is the record, and accepting it again reads that record back.
 *  Returns its id.
 *
 *  The row's `version` and the audit row name what the account read: a company accepts
 *  `nda-v1` (the company body), a personal account `nda-v1-personal` (the personal body it signs
 *  on the mock bundle — `bindingTextKey`, Q1). `ndaVersionFor` is the one switch; the match-time
 *  check (lib/actions/transfers/core/match.ts `buyerEligibility`), the Buy sheet's eligibility,
 *  the browse redaction and Settings › Agreements read the same version (Round 4 · Part 2). */
export async function acceptNdaRow(ctx: { session: AppSession; tenant: TenantContext; audit: StepAudit }, via?: Via): Promise<string | null> {
  const { session, tenant, audit } = ctx
  const version = ndaVersionFor(session.accountKind)
  const found = await asBuyerTenant(tenant, async (tx) => {
    const fresh = await rows<{ id: string }>(
      tx,
      raw`insert into market.buyer_nda_acceptance (tenant_id, version, accepted_by, ip)
          values (${tenant.tenantId}::uuid, ${version}, ${session.userId}::uuid, ${session.ip ?? null}::inet)
          on conflict (tenant_id, version) do nothing
          returning id::text`,
    )
    if (fresh[0]) return fresh
    return rows<{ id: string }>(tx, raw`select id::text from market.buyer_nda_acceptance where tenant_id = ${tenant.tenantId}::uuid and version = ${version}`)
  })
  const id = found[0]?.id ?? null
  await audit('market_buyer.nda.accept', `buyer_nda_acceptance:${id ?? 'unknown'}`, {
    version,
    text: bindingTextKey('market-buyer.nda.body', session),
    ...viaMeta(via),
  })
  return id
}

/** Sign the buyer's own-use pledge (`core.acknowledgement`, kind `mirror_intermediation_ban`) at
 *  the version in force for the account's kind — the write and the audit row of
 *  `signAcknowledgementAction` (ADR-15), the action name included, so a pledge signed in the Buy
 *  sheet reads exactly like one signed in Settings › Agreements. Returns whether a row was new. */
export async function signOwnUsePledge(ctx: { session: AppSession; tenant: TenantContext; audit: StepAudit }, via?: Via): Promise<{ created: boolean }> {
  const { session, tenant, audit } = ctx
  const kind = 'mirror_intermediation_ban' as const
  const version = acknowledgementVersionFor(kind, session.accountKind)
  const inserted = await asStaff(session.userId, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`insert into core.acknowledgement (tenant_id, kind, version, signed_by, ip)
          values (${tenant.tenantId}::uuid, ${kind}::core.acknowledgement_kind, ${version},
                  ${session.userId}::uuid, ${session.ip ?? null}::inet)
          on conflict (tenant_id, kind, version) do nothing
          returning id`,
    ),
  )
  await audit('onboarding.acknowledgement.sign', `tenant:${tenant.tenantId}`, { kind, version, alreadySigned: inserted.length === 0, ...viaMeta(via) })
  return { created: inserted.length > 0 }
}
