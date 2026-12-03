/* Settings › Security (W4-L1, 26 Sep 2026; w4-settings-front.md §1.3, §4.9; DESIGN-DIRECTION T5).

     Security
     Your sign-in        Password and two-step sign-in are on.        [Open Account security]
     Passkeys            Two passkeys                                  [Manage passkeys]
     ─────────────────────────────────────────────────────────────────────────────────────────
     Company activity                               [Verify chain]   [Export CSV]
     ─────────────────────────────────────────────────────────────────────────────────────────
     (the audit log: the latest twenty events, newest first)

   It replaces /settings/security (a pointer since SEC-036) and /register/audit. Every customer seat
   reads it.

   YOUR SIGN-IN is the person's, not the organisation's, so it is one row: the REAL two-step state
   (`twoStepState`, lib/auth/mfa.ts) and the way to Account › Security, where the password, the
   two-step set-up and the sessions are (SEC-036). No password or session form here, and never a
   line saying two-step sign-in is "not available": it is built and required (D2, SEC-011, V19).

   COMPANY ACTIVITY is the organisation's hash-chained audit trail, as /register/audit drew it:
     · the log is the one log component (`components/ui/audit-log`, filters off: its filter bar's
       labels are English-only), the latest twenty events; the action code stays the headline,
       because an audit trail is the one place the code IS the word (rule 10), in the sans face;
     · "Verify chain" recomputes the whole chain from the stored columns ON DEMAND (`?verify=1`) —
       every visit does not pay for a verdict nobody asked for — and the verdict is one sentence,
       its count a <Rate>; the head hash is the evidence, copied not read, in a closed fold;
     · "Export CSV" is drawn only for `register.export`; what the export carries is said only to a
       seat that has it, and the IP addresses only to the seats whose export carries them
       (`AUDIT_IP_VERB`, LP-5). The page itself never reads an address.
   The export answers at /settings/audit/export (B1-R moved the handler, V27; the old
   /register/audit/export answers 308 there).

   A PERSONAL ACCOUNT reads "Audit trail" over the same log — never "Company activity" (debt #52).

   PASSKEYS (Round 4 · Part 2, debt register #3; founder Q4) are the person's too: one row with how
   many they hold and the way to Account › Security's Passkeys card, where they are added and
   removed. A count that cannot be read says nothing rather than "None yet" (the card says why). */
import type { ReactElement } from 'react'
import { getTranslations } from 'next-intl/server'
import { KeyRound, Landmark, Settings2, ShieldCheck, Store, UserRound } from 'lucide-react'

import { roleName } from '@/components/admin/glosses'
import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { Rate } from '@/components/figure'
import { fillParts } from '@/components/register/sentence'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-row'
import { AuditLog, type AuditLogItem } from '@/components/ui/audit-log'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { twoStepState } from '@/lib/auth/mfa'
import { passkeysOf } from '@/lib/auth/passkey-policy'
import { activeTenant } from '@/lib/auth/session'
import { stamp } from '@/lib/fmt/fmt-v0'
import { AUDIT_IP_VERB, auditEvents, verifyTenantChain } from '@/lib/queries/register/governance'
import { routes, withQuery } from '@/lib/routes'
import { mayReadSection } from '@/lib/settings/sections'
import type { SettingsSectionProps } from './types'

/** The events the section shows; the export carries every one. */
const LATEST = 20

const ICONS: Record<string, ReactElement> = {
  auth: <UserRound className="size-3" />,
  register: <Landmark className="size-3" />,
  market: <Store className="size-3" />,
  compliance: <ShieldCheck className="size-3" />,
  settings: <Settings2 className="size-3" />,
  onboarding: <KeyRound className="size-3" />,
}

export async function SecuritySection(p: SettingsSectionProps) {
  if (!mayReadSection(p.reads, 'security')) return null
  const { session, locale } = p
  const ctx = activeTenant(session)
  const [s, t, c, acc, adm] = await Promise.all([getTranslations('settings'), getTranslations('register'), getTranslations('common'), getTranslations('account'), getTranslations('admin')])

  const canExport = p.ctx.can('register.export')
  /* What the export holds is said only to a seat that has the export, and the IP addresses only to
     the seats whose export carries them. `auditEvents` below never selects an address. */
  const holds = canExport ? (p.ctx.can(AUDIT_IP_VERB) ? 'identifiers' : 'identifiersNoIp') : null
  const [twoStep, passkeys, events, verdict] = await Promise.all([
    twoStepState(session),
    passkeysOf(session.userId),
    ctx ? auditEvents(ctx, LATEST) : Promise.resolve([]),
    ctx && p.q.verify ? verifyTenantChain(ctx) : Promise.resolve(null),
  ])

  /* The audit resource's type, in words (P20s). A type the list has no word for is spelled with
     spaces, never `snake_case`; a resource that is an address (`/settings?…`) names no type. */
  const resourceWord = (resource: string | null): string | undefined => {
    const type = resource?.split(':')[0]
    if (!type || !/^[a-z][a-z0-9_]*$/.test(type)) return undefined
    return s.has(`security.resource.${type}` as never) ? s(`security.resource.${type}` as never) : type.replaceAll('_', ' ')
  }

  const signIn = twoStep.enabled ? s('security.twoStepOn') : twoStep.required ? s('security.twoStepOff') : acc('twoStep.off')
  // A count reaches the page through <Rate> (rule 1), never as a bare digit in the sentence.
  const passkeyLine =
    passkeys === null
      ? null
      : passkeys.length === 0
        ? s('security.passkeyNone')
        : passkeys.length === 1
          ? s('security.passkeyOne')
          : fillParts(s.raw('security.passkeyMany') as string, { count: <Rate v={String(passkeys.length)} unit="count" decimals={0} /> })

  const items: AuditLogItem[] = events.map((e) => ({
    id: e.id,
    // The code is the right word in an audit trail (rule 10); the typewriter is not (Wave 1).
    title: <code className="font-sans">{e.action}</code>,
    // The resource's TYPE as a word, never `type:uuid` nor `weekly_digest` in visible copy; the export
    // carries it whole.
    description: resourceWord(e.resource),
    timestamp: stamp(e.at),
    // Not one of this organisation's people: a job, or Exchange of AI's own staff.
    actor: e.actorName ?? c('app.name'),
    // The role as its name (`signing_officer` is a code; "Signing officer" is the word).
    type: e.actorRole ? roleName(adm, e.actorRole) : undefined,
    icon: ICONS[e.action.split('.')[0]] ?? <ShieldCheck className="size-3" />,
  }))

  const exportHref = `/${locale}${routes.settings.auditExport}`
  const actions = (
    <>
      <Button asChild variant="outline" size="sm">
        <Link href={withQuery(routes.settings.root, { section: 'security', verify: '1' })} scroll={false} data-settings-action="verify-chain">
          {t('audit.verify')}
        </Link>
      </Button>
      {canExport ? (
        <Button asChild variant="outline" size="sm">
          <a href={exportHref} download data-settings-action="export">
            {t('audit.export')}
          </a>
        </Button>
      ) : null}
    </>
  )

  return (
    <div data-settings-body="security">
      <SettingsGroup name="sign-in">
        <SettingsRow
          name="sign-in"
          label={s('security.you')}
          value={signIn}
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={routes.account.security} data-settings-action="account-security">
                {s('security.open')}
              </Link>
            </Button>
          }
        />
        {passkeyLine === null ? null : (
          <SettingsRow
            name="passkeys"
            label={s('security.passkey')}
            value={passkeyLine}
            action={
              <Button asChild variant="outline" size="sm">
                <Link href={`${routes.account.security}#passkeys`} data-settings-action="passkeys">
                  {s('security.passkeyManage')}
                </Link>
              </Button>
            }
          />
        )}
      </SettingsGroup>

      <SettingsGroup name="activity" title={p.audience.personal ? t('audit.title') : s('security.activity')} action={actions}>
        <div className="pt-4">
          {verdict ? (
            <div data-chain-verified={verdict.ok ? 'true' : 'false'} role={verdict.ok ? 'status' : undefined} className="mb-5">
              {verdict.ok ? (
                <p className="mt-0 mb-2 text-footnote">{fillParts(t.raw('audit.verified') as string, { rows: <Rate v={String(verdict.rows)} unit="count" decimals={0} /> })}</p>
              ) : (
                <div className="mb-2">
                  <Refusal code="audit_chain_broken" rule="ADR-05; 05 §2.9" message={t('audit.broken', { id: verdict.brokenAtId ?? '—' })} labels={p.ctx.refusalLabels} />
                </div>
              )}
              {verdict.headHash ? (
                <Fold name="head-hash" summary={c('fingerprint')}>
                  <code className="block break-all text-caption" data-head-hash translate="no">
                    {verdict.headHash}
                  </code>
                </Fold>
              ) : null}
            </div>
          ) : null}
          {holds ? <p className="mt-0 mb-3 text-footnote text-muted-foreground">{t(`audit.${holds}`)}</p> : null}
          <AuditLog
            items={items}
            enableFilters={false}
            labels={{
              openRecord: t('audit.logOpenRecord'),
              reviewChange: t('audit.logReviewChange'),
              copyId: t('audit.logCopyId'),
              empty: t('audit.logEmpty'),
            }}
          />
        </div>
      </SettingsGroup>
    </div>
  )
}
