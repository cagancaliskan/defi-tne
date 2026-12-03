/* Accepting an invitation — the door that bypasses the waitlist.

   It bypasses it because it is not a shortcut: somebody who already holds a seat put their
   name to this (`auth.invitation.inviter_id`), which is the same decision the desk makes at
   the other door. The page shows whose decision it was, what role is offered and when the
   invitation stops being valid, because "accept" should not be the first time any of those
   are visible.

   20 Sep 2026 — THE ROLE GLOSS WAS THE COLUMN HEADING.

   Every invitation printed `<StateChip gloss={s('roles.roleColumn')} />`, which is the
   string "Role". So an invitation to `owner` and an invitation to `viewer` read identically
   to a sighted reader: the same word, in the same badge, with the only difference hidden in
   a `title`. CLAUDE.md rule 10 is explicit that the gloss is what a reader meets first, and
   the role's own gloss already exists, in both locales, at `admin.roles.<role>` — the
   sentence the permissions page uses. It is read through `.raw()` so an unglossed role
   falls back to its own code instead of throwing.

   The role and the expiry are the two things worth a tile, and they are the two the kv list
   buried at rows three and four of five. What is left in the list is names — the
   organisation, the inviter, the address the link was sent to — which cannot be figures
   under rule 1 and must not be dressed as them.

   TWO TILES, NOT THREE, AND THE MISSING ONE IS THE FINDING. An "invitation state" tile
   would read `pending` on every load this page ever renders: the guard above returns the
   refusal for anything that is not pending and not expired, so by the time the form is
   drawn the state is a constant. A tile that always reads one value is furniture. The state
   IS on the page — it is the refusal on the other branch.

   24 Sep 2026 (Wave 1 quiet pass) — AND NOW NO TILES AT ALL. The organisation, the role and
   the deadline are one sentence ("Northwind invites you as Signing officer. The invitation
   expires 26 Sep 2026 14:00 UTC."), which is how a person would say it. The role is its
   name, not its code; the deadline is the invitation's own `expires_at`, so the separate
   "expires 48 hours after it is sent" rule under the form went too — it restated the same
   deadline less exactly. What stays in the list is who sent it and to which address.

   26 Sep 2026 (W4-L3; w4-settings-front.md §6.5) — THE FRAME ONLY. One 400 px card, "Sign in"
   the header's door; the expired branch lost its "Back to sign in" line to that door. The
   valid branch keeps "Already have an account? Sign in" under the form, because that link
   carries `?next=` back to this invitation and the header's door does not. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { AuthCard } from '@/components/auth/auth-card'
import { PasswordFieldProvider } from '@/components/auth/password-field'
import { AcceptInvitationForm } from '@/components/auth/simple-forms'
import { EmptyState } from '@/components/app/empty-state'
import { Refusal } from '@/components/app/refusal'
import type { Locale } from '@/i18n/routing'
import { refusalRule } from '@/components/auth/refusals'
import { roleName } from '@/components/admin/glosses'
import { stamp } from '@/lib/fmt/fmt-v0'
import { signInHref } from '@/components/auth/refusal-copy'
import { landingForRole } from '@/lib/auth/landing'
import { getSession } from '@/lib/auth/session'
import { safeNextPath } from '@/lib/auth/step-up'
import { invitationById } from '@/lib/queries/auth/tenant'
import { routes } from '@/lib/routes'

export default async function InvitePage({ params }: PageProps<'/[locale]/invite/[token]'>) {
  const { locale, token } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const s = await getTranslations('settings')
  const c = await getTranslations('common')
  const adm = await getTranslations('admin')

  const invitation = await invitationById(token)
  const session = await getSession()
  const refusalLabels = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }

  if (!invitation || invitation.status !== 'pending' || invitation.expired) {
    return (
      <AuthCard locale={locale as Locale} here={routes.auth.invite(token)} door="signIn" title={t('invite.title')}>
        <Refusal
          code="invitation_expired"
          rule={refusalRule('invitation_expired')}
          message={t('invite.expired')}
          labels={refusalLabels}
        />
      </AuthCard>
    )
  }

  const signedInAsInvitee = session?.email.toLowerCase() === invitation.email.toLowerCase()

  /* SECURITY-R1 (25 Sep 2026). The token is posted on exactly as it arrived — a bare id, or the
     mailed `<id>.<proof>` whose proof the new-account branch needs (SEC-002 fix round); the form
     never checks its shape, `acceptInvitationAction` parses it. And an invitee who already has an
     account is not signed in here is offered sign-in BEFORE typing a password for an account that
     exists: the link comes back to this page (`next`, held to `safeNextPath`), where the form then
     accepts as them. The same link is the answer to `sign_in_to_accept` (form-parts.tsx). */
  const here = safeNextPath(`/${locale}${routes.auth.invite(token)}`)

  /* The role's short NAME (`admin.roleName.*`), the words a person uses for it; the slug stays
     the record's own value. A role that has no name yet falls back to its code rather than
     throwing on a page a stranger opens from a link in an email. */
  const role = invitation.role
  const summary = role
    ? t('invite.summary', { org: invitation.organizationName, role: roleName(adm, role), date: stamp(invitation.expiresAt) })
    : t('invite.summaryNoRole', { org: invitation.organizationName, date: stamp(invitation.expiresAt) })

  return (
    <AuthCard
      locale={locale as Locale}
      here={routes.auth.invite(token)}
      door="signIn"
      title={t('invite.title')}
      footerNote={
        !signedInAsInvitee && here ? (
          <span>
            {t('signup.haveAccount')} <InlineLink href={signInHref(here)}>{t('login.submit')}</InlineLink>
          </span>
        ) : undefined
      }
    >
      <p className="mt-0 mb-5" data-invite-summary>
        {summary}
      </p>

      <KeyValueList
        dense
        className="mb-5"
        items={[
          { label: t('invite.invitedBy'), value: invitation.inviterName },
          { label: t('shared.emailLabel'), value: <span className="[overflow-wrap:anywhere]">{invitation.email}</span> },
        ]}
      />

      <PasswordFieldProvider names={{ show: t('shared.passwordShow'), hide: t('shared.passwordHide') }}>
        <AcceptInvitationForm
          locale={locale as Locale}
          invitationId={invitation.id}
          needsAccount={!signedInAsInvitee}
          done={
            <div role="status">
              <p className="m-0 mb-4 text-foreground">{t('invite.accepted')}</p>
              <EmptyState
                sentence={t('invite.acceptedBody')}
                action={{ label: t('invite.acceptedGo'), href: landingForRole(invitation.role) }}
              />
            </div>
          }
          labels={{
            name: s('members.tableName'),
            password: t('shared.passwordLabel'),
            passwordHint: t('shared.passwordHint'),
            passwordShow: t('shared.passwordShowWord'),
            passwordHide: t('shared.passwordHideWord'),
            submit: signedInAsInvitee ? t('invite.acceptExisting', { email: invitation.email }) : t('invite.acceptNew'),
            submitting: t('shared.submitting'),
            expired: t('invite.expired'),
            exclusive: t('invite.exclusive'),
            fallback: t('shared.genericError'),
            refusal: refusalLabels,
          }}
        />
      </PasswordFieldProvider>
    </AuthCard>
  )
}
