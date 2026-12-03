/* The Passkeys card on Account › Security (Round 4 · Part 2, debt register #3; founder Q4).

     Passkeys
     Sign in with your fingerprint, face or screen lock. A passkey counts as two-step sign-in.
     Work laptop · Synced to your other devices        Added 12 Oct 2026 · Last used …   [Remove]
     [Name this passkey ______]  [Add a passkey]

   One fact per line, one action each. A passkey is added only with two-step sign-in on (Q4), so
   with it off the card says so and offers nothing; at the limit it offers no add. An impersonated
   session reads the list and is offered nothing (the actions refuse it anyway). A list that cannot
   be read says so rather than "No passkey yet." Every word is read here and handed to the client
   forms (components/auth/passkey-forms.tsx): `account` never reaches the browser (SEC-019). */
import { getTranslations } from 'next-intl/server'

import { Panel } from '@/components/app/panel'
import { commonLabels } from '@/components/account/labels'
import { Stamp } from '@/components/figure/stamp'
import { PASSKEY_LIMIT, type PasskeyRow } from '@/lib/auth/passkey-policy'
import { routes } from '@/lib/routes'
import { herePath, stepUpHref } from './refusal-copy'
import { AddPasskeyForm, RemovePasskeyButton, type PasskeyLabels } from './passkey-forms'

/** The refusal codes the passkey forms can receive beyond Account › Security's own. */
const PASSKEY_REFUSALS = ['passkey_needs_two_step', 'passkey_not_found', 'passkey_verification_failed', 'passkey_limit'] as const

export async function PasskeysCard({
  locale,
  passkeys,
  twoStepOn,
  acting,
}: {
  locale: 'en' | 'tr'
  /** The person's passkeys, newest first; null when they could not be read. */
  passkeys: PasskeyRow[] | null
  twoStepOn: boolean
  /** False under impersonation: the list is read, nothing is offered. */
  acting: boolean
}) {
  const t = await getTranslations('account')
  const base = await commonLabels()
  const common = { ...base, refusals: { ...base.refusals, ...Object.fromEntries(PASSKEY_REFUSALS.map((c) => [c, t(`refusals.${c}`)])) } }
  const labels: PasskeyLabels = {
    add: t('passkey.add'),
    nameLabel: t('passkey.nameLabel'),
    nameHint: t('passkey.nameHint'),
    confirmTitle: t('passkey.confirmTitle'),
    waiting: t('passkey.waiting'),
    added: t('passkey.added'),
    cancelled: t('passkey.cancelled'),
    unsupported: t('passkey.unsupported'),
    remove: t('passkey.remove'),
    removeTitle: t('passkey.removeTitle'),
    removeBody: t('passkey.removeBody'),
    removeSubmit: t('passkey.removeSubmit'),
    removed: t('passkey.removed'),
  }
  const confirmHref = stepUpHref(herePath(locale, routes.account.security))
  const deviceWord = (p: PasskeyRow) => (p.deviceType === 'multiDevice' ? t('passkey.deviceSynced') : t('passkey.deviceSingle'))
  const count = passkeys?.length ?? 0
  const mayAdd = acting && twoStepOn && passkeys !== null && count < PASSKEY_LIMIT

  return (
    <Panel title={t('passkey.heading')} id="passkeys">
      <p className="mt-0 text-muted-foreground">{t('passkey.lede')}</p>
      {passkeys === null ? (
        <p className="mt-0 text-muted-foreground" data-passkeys="unreadable">
          {t('sessions.unreadable')}
        </p>
      ) : passkeys.length === 0 ? (
        <p className="mt-0" data-passkeys="none">
          {t('passkey.none')}
        </p>
      ) : (
        <ul className="m-0 mb-3 list-none divide-y divide-border p-0" data-passkeys="">
          {passkeys.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5" data-passkey={p.id}>
              <div className="min-w-0">
                {/* A passkey with no name is called by where it lives; a named one says it once. */}
                <p className="m-0 font-medium">{p.name ?? deviceWord(p)}</p>
                {p.name ? <p className="m-0 text-footnote text-muted-foreground">{deviceWord(p)}</p> : null}
                <p className="m-0 text-footnote text-muted-foreground">
                  {t('passkey.addedOn')} {p.createdAt ? <Stamp iso={p.createdAt} mode="date" /> : '—'} ·{' '}
                  {p.lastUsedAt ? (
                    <>
                      {t('passkey.lastUsed')} <Stamp iso={p.lastUsedAt} />
                    </>
                  ) : (
                    t('passkey.neverUsed')
                  )}
                </p>
              </div>
              {acting ? <RemovePasskeyButton locale={locale} passkeyId={p.id} labels={labels} common={common} confirmHref={confirmHref} /> : null}
            </li>
          ))}
        </ul>
      )}
      {acting && !twoStepOn ? (
        <p className="mt-0 text-muted-foreground" data-passkeys-need-two-step="">
          {t('passkey.needsTwoStep')}
        </p>
      ) : null}
      {mayAdd ? <AddPasskeyForm locale={locale} labels={labels} common={common} confirmHref={confirmHref} /> : null}
    </Panel>
  )
}
