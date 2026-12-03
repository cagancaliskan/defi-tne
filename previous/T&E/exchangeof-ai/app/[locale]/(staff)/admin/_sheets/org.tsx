/* Admin › Organisations › one organisation (`?sheet=org&id=`; Wave 6, W6-L3, 26 Sep 2026;
   w6-staff-merges.md §6.9, BUILD-SPEC-W3-7 V15 and §8.2).

     ┌ Northwind Systems Inc ───────────────────────── [Active]   × ┐
     │ Nothing needs doing here.                  [data-sheet-nothing]
     │ Kind      Customer
     │ People    5
     │ Created   10 Aug 2025
     │ [ Find people in Northwind Systems Inc → ]   (outline)
     │ ▸ More   (Suspend… / Restore…, a reason, the consequence)
     └──────────────────────────────────────────────────────────────┘

   NO MEMBER TABLE (SECURITY-R2 SEC2-015, lens LP2-01; founder Q-F2). The organisation's facts and
   how many people sit in it — `orgSheet`, which selects no member row and writes its REQUIRED
   `admin.orgs.view` row before the facts return — and one way to its people: "Find people in …",
   the audited People search scoped to this organisation. The identity tier and the jurisdiction
   the design drew are compliance's facts, which `orgSheet` does not select (ADR-0012): they are
   not drawn, not invented.

   The title and the body read the organisation once per request (`cache`), so one sheet is one
   audit row. The page has gated the seat (the area, the page rule and `sheet=org`'s own rule,
   `admin.orgs`) before this renders; the sheet never opens a session of its own.

   Suspend asks for a reason and says what happens, inside its own form (<ConfirmSubmit>, works
   with JavaScript off), behind a fresh "Confirm it's you" the action asks for (SEC-011). It is
   not drawn for the operating organisation or the administrator's own: the action refuses both
   (`cannot_suspend_staff_org`, SEC-001), so it could only ever teach the rule by refusing.

   CREATE ORGANISATION (`?sheet=new-org`; Round 3 · Stage 6, plan Part 4d). <AdminNewOrgSheet> is a
   flow sheet: the kind (a provider, a regulator, the index administrator), the name, the first
   person's email, one button (`createOrgAction`). The person must already have an account and no
   seat; the action asks for a fresh "Confirm it's you" and its refusals name each rule. The
   21st.dev catalog was searched ("create organization form in a side sheet": shadcnspace sheet-01,
   cnippet-dev v-sheet-1 / v-sheet-7) — each is the stock shadcn Sheet with labelled inputs, which
   is what <RouteSheet> already is; nothing was installed. */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense } from 'react'

import { AdminForm, SubmitButton } from '@/components/admin/admin-form'
import { adminFormLabels } from '@/components/admin/form-labels'
import { searchPageHref } from '@/components/admin/org-search'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { userStatusTone } from '@/components/figure/state-groups'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { createOrgAction, restoreOrgAction, suspendOrgAction } from '@/lib/actions/admin/orgs'
import { can } from '@/lib/auth/access'
import type { AppSession } from '@/lib/auth/session'
import { orgSheet, type OrgRow } from '@/lib/queries/admin/orgs'

/** An organisation type's word in the Kind column and fact (`admin.orgs.kind.*`). */
export const ORG_KIND: Record<string, string> = {
  customer: 'customer',
  provider: 'provider',
  te_staff: 'operator',
  benchmark_admin: 'indexAdmin',
  regulator_readonly: 'regulator',
}

/** The admin translator, narrowed to what these helpers ask (components/admin/glosses.ts does the
 *  same): a key built at runtime is not one of next-intl's literal paths. */
type Translator = (key: string) => string

/** "Customer", "Operator", … — the code when a new type has no word yet. */
export function kindWord(t: unknown, orgType: string): string {
  const k = ORG_KIND[orgType]
  return k ? (t as Translator)(`orgs.kind.${k}`) : orgType
}

/** Active or Suspended — a chip, the code (`active` / `suspended`) in `title`. */
export function Standing({ suspended, t }: { suspended: boolean; t: unknown }) {
  const code = suspended ? 'suspended' : 'active'
  return <StateChip code={code} gloss={(t as Translator)(`users.statusShort.${code}`)} tone={userStatusTone(code)} />
}

/** One read per request: the title and the body share it, so the sheet writes one row. */
const loadOnce = cache((session: AppSession, id: string): Promise<OrgRow | null> => orgSheet(session, id))

export type AdminOrgSheetProps = {
  session: AppSession
  locale: Locale
  id: string
  /** The page without `sheet`/`id` (the search it was opened from is kept). */
  closeHref: string
  /** This sheet's own address, for the step-up's return. */
  selfHref: string
}

export async function AdminOrgSheet(p: AdminOrgSheetProps) {
  const [t, c] = await Promise.all([getTranslations('admin'), getTranslations('common')])
  return (
    <RouteSheet
      kind="org"
      id={p.id}
      closeHref={p.closeHref}
      title={<OrgTitle {...p} />}
      status={<OrgStatus {...p} />}
      description={t('orgs.title')}
      descriptionHidden
      closeLabel={c('sheet.close')}
    >
      <Suspense key={`admin-org:${p.id}`} fallback={<GhostRecord rows={5} cols={1} />}>
        <OrgBody {...p} />
      </Suspense>
    </RouteSheet>
  )
}

async function OrgTitle({ session, id }: AdminOrgSheetProps) {
  const t = await getTranslations('admin')
  const org = await loadOnce(session, id)
  if (!org) return <>{t('orgs.title')}</>
  return <>{org.displayName}</>
}

/** The organisation's standing, under its name (`status`, Round 4 · polish §1.9). */
async function OrgStatus({ session, id }: AdminOrgSheetProps) {
  const t = await getTranslations('admin')
  const org = await loadOnce(session, id)
  return org ? <Standing suspended={org.suspended} t={t} /> : null
}

async function OrgBody(p: AdminOrgSheetProps) {
  const [t, x] = await Promise.all([getTranslations('admin'), getTranslations('transfers')])
  const org = await loadOnce(p.session, p.id)
  if (!org) return <EmptyState sentence={t('shared.notFound')} />

  const mayPeople = can(p.session, 'admin.users')
  const maySuspend = can(p.session, 'admin.orgs') && org.orgType !== 'te_staff' && org.id !== p.session.organizationId
  const formLabels = maySuspend ? await adminFormLabels(p.locale, p.selfHref) : null

  return (
    <div className="flex flex-col gap-5" data-admin-org-sheet={org.id} data-template="record" data-slug={org.slug}>
      <p className="m-0 text-footnote text-muted-foreground" data-sheet-nothing="">
        {t('orgs.sheet.nothing')}
      </p>

      <KeyValueList
        bordered={false}
        className="-mx-3.5"
        items={[
          {
            label: t('orgs.col.kind'),
            value: (
              <span title={org.orgType} data-code={org.orgType}>
                {kindWord(t, org.orgType)}
              </span>
            ),
          },
          // SEC2-015: how many people sit in it, never who. "Find people in …" is the way to them.
          { label: t('orgs.col.people'), value: <Rate v={org.memberCount.value} unit="count" decimals={0} /> },
          { label: t('orgs.created'), value: org.createdAt ? <Stamp iso={org.createdAt} mode="date" /> : '—' },
        ]}
      />

      {mayPeople ? (
        <div>
          <Button asChild variant="outline" size="sm">
            <Link href={searchPageHref('people', { orgId: org.id })} data-find-people={org.id}>
              {t('orgs.sheet.findPeople', { org: org.displayName })}
              <span aria-hidden> →</span>
            </Link>
          </Button>
        </div>
      ) : null}

      {maySuspend && formLabels ? (
        <div className="flex flex-col divide-y border-t [&>details]:py-3">
          <Fold name="more" summary={x('sheet.fold.more')}>
            {org.suspended ? (
              <AdminForm action={restoreOrgAction} hidden={{ orgId: org.id }} labels={formLabels}>
                <SubmitButton label={t('orgs.restore')} pendingLabel={t('shared.submitting')} size="sm" />
              </AdminForm>
            ) : (
              <AdminForm action={suspendOrgAction} hidden={{ orgId: org.id }} labels={formLabels}>
                <ConfirmSubmit
                  testId={`suspend-org-${org.id}`}
                  labels={{ title: t('orgs.suspendConfirmTitle'), consequence: t('orgs.suspendConsequence'), trigger: t('orgs.suspend'), cancel: t('shared.cancel') }}
                >
                  <div className="grid w-full grid-cols-1 gap-1 text-caption text-muted-foreground">
                    <label htmlFor={`suspend-reason-${org.id}`}>{t('orgs.suspendReason')}</label>
                    <Input id={`suspend-reason-${org.id}`} name="reason" required minLength={3} maxLength={500} autoComplete="off" />
                  </div>
                  <SubmitButton label={t('orgs.suspend')} pendingLabel={t('shared.submitting')} size="sm" />
                </ConfirmSubmit>
              </AdminForm>
            )}
          </Fold>
        </div>
      ) : null}
    </div>
  )
}

/** The kinds "Create organisation" offers. The operating organisation is one, and exists; a
 *  customer comes through the waitlist. */
const NEW_ORG_KINDS = ['provider', 'regulator_readonly', 'benchmark_admin'] as const

/** The native select's look: the admin forms' own (they post without JavaScript). */
const SELECT = 'r border border-border bg-background px-2 py-1.5 text-footnote'

export async function AdminNewOrgSheet({ locale, closeHref, selfHref }: { locale: Locale; closeHref: string; selfHref: string }) {
  const [t, c] = await Promise.all([getTranslations('admin'), getTranslations('common')])
  const formLabels = await adminFormLabels(locale, selfHref, { remedy: null })
  const title = t('orgs.create.title')
  return (
    <RouteSheet kind="new-org" id="" closeHref={closeHref} title={title} description={t('orgs.title')} descriptionHidden closeLabel={c('sheet.close')}>
      <div data-template="flow" data-admin-sheet="new-org">
        <AdminForm action={createOrgAction} labels={formLabels}>
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
            {t('orgs.col.kind')}
            <select name="orgType" defaultValue="provider" className={SELECT} required>
              {NEW_ORG_KINDS.map((k) => (
                <option key={k} value={k}>
                  {kindWord(t, k)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
            <label htmlFor="new-org-name">{t('orgs.create.name')}</label>
            <Input id="new-org-name" name="name" required minLength={2} maxLength={200} autoComplete="off" />
          </div>
          <div className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
            <label htmlFor="new-org-first">{t('orgs.create.first')}</label>
            <Input id="new-org-first" name="firstEmail" type="email" required autoComplete="off" aria-describedby="new-org-first-hint" />
            <p id="new-org-first-hint" className="m-0">
              {t('orgs.create.firstHint')}
            </p>
          </div>
          <div>
            <SubmitButton label={t('orgs.create.submit')} pendingLabel={t('shared.submitting')} />
          </div>
        </AdminForm>
      </div>
    </RouteSheet>
  )
}
