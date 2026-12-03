/* Settings › Company — or "Your details" for a personal account (W4-L1, 26 Sep 2026;
   w4-settings-front.md §4.2, §4.3, §4.9; DESIGN-DIRECTION T5).

     Company
     Company details                                                         [Edit]
     ──────────────────────────────────────────────────────────────────────────────
     Legal name             Northwind Systems Inc
                            Registration number 5512093
     Registered address     1 Northwind Way, New York 10001, United States
     Tax residency          United States
     Email domain           northwind.example

     Verification
     ──────────────────────────────────────────────────────────────────────────────
     Level                  Can sell
     ▸ What we check at each level

   It replaces /settings/org, /onboarding/profile and the Verification half of /onboarding/kyb
   (the flow itself is `sheet=verify`, ../_sheets/verify.tsx). Every customer seat reads it; only a
   seat holding `settings.org.write` (owner, admin) sees Edit or Apply. Everyone else reads the
   values and ONE line naming who can change them — the product saying no before a form promises.

   EDITING IS INLINE, ONE FORM AT A TIME (`?edit=details`): the details group's rows swap for the
   record form in place, its Cancel takes the Edit button's place, and no other action of the
   section is drawn until Save or Cancel. Which form is the TIER's question (lib/actions/onboarding/
   profile.ts, SEC-004): at T0 nothing is verified yet, so the first save is the declaration itself
   and the onboarding profile form makes it (tax id and reporting framework included); above T0 a
   change to a verified identity goes through `updateOrganizationAction`, which asks the step-up and
   re-opens company verification — said once, above the form, before anyone presses Save. That form is
   components/settings/company-form.tsx: the optional fields in one fold, Save docked on a phone (S13e).

   THE VERIFICATION ROW reads the applicant's own check (`kybChecksForApplicant`, which carries no
   screening field — tests/perimeter/tipping-off.test.ts) and the organisation's tier, through the
   one pure model the verify sheet reads too (components/settings/verification.ts). At most one chip,
   and never a button that cannot act.

   A PERSONAL ACCOUNT (debt #52) reads "Your details": the person, never a company, a registration
   number, a domain or a role (tests/unit/messages/no-officer-words.test.ts). The tax number shows
   its last four characters only; the form shows it whole. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { countryName, countryOptions, timezoneOptions } from '@/components/auth/countries'
import { authFigure } from '@/components/auth/facts'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { ProfileForm } from '@/components/auth/onboarding-forms'
import { PersonalProfileForm } from '@/components/auth/personal-forms'
import { StateChip } from '@/components/figure/state-chip'
import { kybTone } from '@/components/figure/state-groups'
import { Stamp } from '@/components/figure/stamp'
import { fillParts } from '@/components/register/sentence'
import { CompanyIdentityForm } from '@/components/settings/company-form'
import { TaxIdentityForm } from '@/components/settings/tax-identity-form'
import { SettingsGroup, SettingsNote, SettingsRow } from '@/components/settings/settings-row'
import { verificationLine, type VerificationLine } from '@/components/settings/verification'
import { Button } from '@/components/ui/button'
import { TAX_ID_SCHEMES } from '@/domain/identity/tr-id'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { hasPermission } from '@/lib/auth/roles'
import { listOf } from '@/lib/fmt/list'
import { ownPersonalIdentity } from '@/lib/queries/auth/admission'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { kybChecksForApplicant, tenantAdmission, type ApplicantKybCheckRow } from '@/lib/queries/auth/onboarding'
import { seatsOf } from '@/lib/queries/auth/tenant'
import { TAX_ID_KINDS, invoicesWaitingOn, taxIdentityOf } from '@/lib/invoicing/tax-identity'
import { mayReadSection, settingsHref } from '@/lib/settings/sections'
import { VerifySheet } from '../_sheets/verify'
import type { SettingsSectionProps } from './types'

/** A row's one control: an outline `sm` link. The section column has no filled button (§1.2). */
function RowLink({ href, children, name }: { href: string; children: ReactNode; name: string }) {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href} scroll={false} data-settings-action={name}>
        {children}
      </Link>
    </Button>
  )
}

export async function CompanySection(p: SettingsSectionProps) {
  if (!mayReadSection(p.reads, 'company')) return null
  return (
    <>
      {p.audience.personal ? <PersonalDetails {...p} /> : <CompanyDetails {...p} />}
      {/* The section's one sheet (`isSheetOf('company', …)`, resolved by the page). */}
      {p.q.sheet === 'verify' ? <VerifySheet {...p} /> : null}
    </>
  )
}

/* ── the company ───────────────────────────────────────────────────────────────────────── */

async function CompanyDetails(p: SettingsSectionProps) {
  const { tenant, session, locale } = p
  const [s, o, c] = await Promise.all([getTranslations('settings'), getTranslations('onboarding'), getTranslations('common')])
  const mayWrite = p.ctx.can('settings.org.write')
  const editing = p.q.edit === 'details' && p.q.sheet === null
  const editHref = settingsHref('company', { edit: 'details' })

  const impersonated = editing
    ? await impersonationRefusal({
        session,
        can: p.ctx.can,
        permission: 'settings.org.write',
        action: 'auth.organization.update',
        resource: editHref,
        labels: p.ctx.refusalLabels,
      })
    : null

  const checks = await kybChecksForApplicant(tenant.id)
  const latest = checks[0] ?? null
  /* "Apply to sell" is offered to a T1 company only when somebody can sell for it (§4.2). */
  const sells = mayWrite && tenant.kybTier === 'T1' ? (await authorityHoldersOf(tenant.id)).sign.length > 0 : false
  const line = verificationLine(tenant.kybTier, latest, { sells })
  const keptBy = mayWrite ? null : await writersOf(tenant.id, session.userId, locale)

  const address = tenant.registeredAddress ?? {}
  const declared = Boolean(address.line1)
  const addressLine = [address.line1, address.line2, address.city, address.postalCode, address.country ? countryName(address.country, locale) : null]
    .filter(Boolean)
    .join(', ')
  const country = (code: string | null | undefined): ReactNode => (code ? <span title={code}>{countryName(code, locale)}</span> : '—')

  /* ── the record, or its form ── */
  let details: ReactNode
  if (editing && (mayWrite || impersonated)) {
    details = impersonated ?? (tenant.kybTier === 'T0' ? await declarationForm(p) : await identityForm(p))
  } else {
    details = (
      <>
        <SettingsRow
          name="legal-name"
          label={o('profile.legalName')}
          value={tenant.displayName || '—'}
          detail={tenant.registrationNumber ? s('company.regLine', { number: tenant.registrationNumber }) : undefined}
        />
        <SettingsRow name="address" label={o('profile.addressHeading')} value={addressLine || '—'} />
        <SettingsRow name="residency" label={o('profile.taxResidency')} value={country(tenant.taxResidency)} />
        {tenant.corporateDomain ? <SettingsRow name="domain" label={o('profile.corporateDomain')} value={<span translate="no">{tenant.corporateDomain}</span>} /> : null}
      </>
    )
  }

  const detailsAction = editing && (mayWrite || impersonated) ? (
    <RowLink href={settingsHref('company')} name="cancel">
      {s('cancel')}
    </RowLink>
  ) : mayWrite ? (
    <RowLink href={editHref} name="edit">
      {declared ? s('edit') : c('work.setup.company.action')}
    </RowLink>
  ) : null

  return (
    <div data-settings-body="company">
      <SettingsGroup name="details" title={s('company.details')} action={detailsAction}>
        {details}
      </SettingsGroup>

      <SettingsGroup name="verification" title={s('verification.title')}>
        <VerificationRow line={line} latest={latest} action={mayWrite && !editing} personal={false} />
      </SettingsGroup>
      <div className="border-t border-border py-2.5">
        <Fold name="levels" summary={s('verification.whatWeCheck')}>
          <KeyValueList
            bordered={false}
            items={(['t1', 't2', 't3'] as const).map((t) => ({ label: s(`verification.can.${t}`), value: o(`kyb.tiers.${t}.collects`) }))}
          />
          <p className="mt-3 mb-0 max-w-[68ch] text-footnote text-muted-foreground">{o('kyb.bankNote')}</p>
          <p className="mt-2 mb-0 max-w-[68ch] text-footnote text-muted-foreground">
            {o('kyb.incorporationBody', { days: authFigure('kyb.incorporation_age_risk_days'), collateral: authFigure('kyb.young_entity_collateral_ratio') })}
          </p>
        </Fold>
      </div>

      <InvoiceDetails {...p} hidden={editing} />

      {keptBy ? <SettingsNote name="kept-by">{s('keptBy', { names: keptBy })}</SettingsNote> : null}
    </div>
  )
}

/** The form a T0 company declares its record with (the onboarding profile's action). */
async function declarationForm(p: SettingsSectionProps): Promise<ReactNode> {
  const { tenant, locale } = p
  const o = await getTranslations('onboarding')
  const address = tenant.registeredAddress ?? {}
  // A company admitted on the registry path proved no domain and keeps none (W2-L7, D9).
  const registryAdmitted = (await tenantAdmission(tenant.id)).admissionBasis === 'representative_check'
  return (
    <div className="pt-4" data-settings-form="declaration">
      <ProfileForm
        locale={locale}
        showDomain={!registryAdmitted}
        countries={countryOptions(locale)}
        timezones={timezoneOptions()}
        defaults={{
          legalName: tenant.displayName ?? '',
          registrationNumber: tenant.registrationNumber ?? '',
          taxId: address.taxId ?? '',
          jurisdiction: tenant.jurisdiction ?? 'US',
          taxResidency: tenant.taxResidency ?? 'US',
          line1: address.line1 ?? '',
          line2: address.line2 ?? '',
          city: address.city ?? '',
          postalCode: address.postalCode ?? '',
          country: address.country ?? tenant.jurisdiction ?? 'US',
          corporateDomain: tenant.corporateDomain ?? '',
          timezone: tenant.primaryTimezone ?? 'UTC',
          framework: address.reportingFramework ?? 'ifrs16',
        }}
        labels={{
          legalName: o('profile.legalName'),
          registrationNumber: o('profile.registrationNumber'),
          taxId: o('profile.taxId'),
          jurisdiction: o('profile.jurisdiction'),
          taxResidency: o('profile.taxResidency'),
          residencyHint: o('profile.residencyHint'),
          addressHeading: o('profile.addressHeading'),
          addressLine1: o('profile.addressLine1'),
          addressLine2: o('profile.addressLine2'),
          addressCity: o('profile.addressCity'),
          addressPostal: o('profile.addressPostal'),
          addressCountry: o('profile.addressCountry'),
          corporateDomain: o('profile.corporateDomain'),
          timezone: o('profile.timezone'),
          timezoneHint: o('profile.timezoneHint'),
          framework: o('profile.framework'),
          frameworkHint: o('profile.frameworkHint'),
          submit: o('shell.saveOnly'),
          submitting: o('shell.submitting'),
          saved: o('shell.saved'),
          residencyRequired: o('profile.residencyRequired'),
          fallback: o('shell.failed'),
          refusal: p.ctx.refusalLabels,
        }}
      />
    </div>
  )
}

/** The form a verified company changes its record with: it re-opens verification, said first. */
async function identityForm(p: SettingsSectionProps): Promise<ReactNode> {
  const { tenant, locale } = p
  const [s, o, a] = await Promise.all([getTranslations('settings'), getTranslations('onboarding'), getTranslations('auth')])
  const address = tenant.registeredAddress ?? {}
  return (
    <div className="pt-4" data-settings-form="identity">
      <p className="mt-0 mb-4 max-w-[68ch] text-footnote text-muted-foreground" data-re-kyb-notice="">
        {s('org.reKybNotice')}
      </p>
      <CompanyIdentityForm
        locale={locale}
        countries={countryOptions(locale)}
        timezones={timezoneOptions()}
        defaults={{
          displayName: tenant.displayName ?? '',
          registrationNumber: tenant.registrationNumber ?? '',
          jurisdiction: tenant.jurisdiction ?? 'US',
          taxResidency: tenant.taxResidency ?? 'US',
          line1: address.line1 ?? '',
          line2: address.line2 ?? '',
          city: address.city ?? '',
          postalCode: address.postalCode ?? '',
          country: address.country ?? tenant.jurisdiction ?? 'US',
          domain: tenant.corporateDomain ?? '',
          timezone: tenant.primaryTimezone ?? 'UTC',
        }}
        labels={{
          displayName: o('profile.legalName'),
          registrationNumber: o('profile.registrationNumber'),
          jurisdiction: o('profile.jurisdiction'),
          taxResidency: o('profile.taxResidency'),
          addressHeading: o('profile.addressHeading'),
          line1: o('profile.addressLine1'),
          line2: o('profile.addressLine2'),
          city: o('profile.addressCity'),
          postal: o('profile.addressPostal'),
          country: o('profile.addressCountry'),
          domain: o('profile.corporateDomain'),
          timezone: o('profile.timezone'),
          more: s('org.moreDetails'),
          submit: s('org.save'),
          submitting: a('shared.submitting'),
          saved: s('org.saved'),
          savedReKyb: s('org.reKybNotice'),
          fallback: a('shared.genericError'),
          refusal: p.ctx.refusalLabels,
        }}
      />
    </div>
  )
}

/** The names of the people who can change the record (`settings.org.write`: owner, admin),
 *  joined in the reader's language — or null when there is nobody to name. */
async function writersOf(tenantId: string, viewerId: string, locale: Locale): Promise<string | null> {
  const seats = await seatsOf(tenantId, { emails: 'own', viewerId })
  const names = seats.filter((x) => x.status === 'active' && hasPermission(x.role, 'settings.org.write')).map((x) => x.name)
  return names.length > 0 ? listOf(names, locale) : null
}

/* ── the Verification row (company) and the Identity check row (person) ─────────────────── */

async function VerificationRow({
  line,
  latest,
  action,
  personal,
}: {
  line: VerificationLine
  latest: ApplicantKybCheckRow | null
  /** The seat writes the record and no other form is open. */
  action: boolean
  personal: boolean
}) {
  const [s, o, c] = await Promise.all([getTranslations('settings'), getTranslations('onboarding'), getTranslations('common')])
  const verifyHref = settingsHref('company', { sheet: 'verify' })
  const chip =
    latest && (line.kind === 'inReview' || line.kind === 'declined' || line.kind === 'expired') ? (
      <StateChip
        code={latest.status}
        gloss={line.kind === 'inReview' ? o('kyb.statusPending') : line.kind === 'declined' ? o('kyb.statusFailed') : o('kyb.statusExpired')}
        tone={kybTone(latest.status)}
      />
    ) : undefined

  let value: ReactNode
  switch (line.kind) {
    case 'readOnly':
      value = personal ? c('work.setup.verification.personalCharts') : s('verification.readOnly')
      break
    case 'inReview':
      value = fillParts(s.raw('verification.inReview') as string, {
        date: <Stamp iso={line.since} mode="date" />,
        days: authFigure('kyb.decision_sla_bd'),
      })
      break
    case 'level':
      // A person's cleared check says so; "Can buy" would be false while their texts are pending (D11).
      value = personal ? o('kyb.statusCleared') : s(`verification.can.${line.level}`)
      break
    case 'declined':
    case 'expired':
      value = personal ? c('work.setup.verification.personalCharts') : s(`verification.can.${line.level}`)
      break
  }

  const actionLabel =
    line.kind === 'readOnly'
      ? personal
        ? c('work.setup.verification.personalAction')
        : s('verification.apply')
      : line.kind === 'level' && line.action === 'applySell'
        ? s('verification.applySell')
        : line.kind === 'declined' || line.kind === 'expired'
          ? s('verification.applyAgain')
          : null

  return (
    <SettingsRow
      name="verification"
      label={personal ? c('work.setup.verification.personalTitle') : s('verification.level')}
      value={value}
      chip={chip}
      action={action && actionLabel ? <RowLink href={verifyHref} name="verify">{actionLabel}</RowLink> : undefined}
    />
  )
}

/* ── a person: "Your details" ──────────────────────────────────────────────────────────── */

async function PersonalDetails(p: SettingsSectionProps) {
  const { tenant, session, locale } = p
  const [s, o, a, c] = await Promise.all([getTranslations('settings'), getTranslations('onboarding'), getTranslations('auth'), getTranslations('common')])
  const mayWrite = p.ctx.can('settings.org.write')
  const editing = p.q.edit === 'details' && p.q.sheet === null
  const editHref = settingsHref('company', { edit: 'details' })

  const impersonated = editing
    ? await impersonationRefusal({
        session,
        can: p.ctx.can,
        permission: 'settings.org.write',
        action: 'onboarding.profile.save',
        resource: editHref,
        labels: p.ctx.refusalLabels,
      })
    : null

  // The person's own row, read in the tenant session (J30) — only the account's own seat reads it.
  const [person, checks, admission] = await Promise.all([
    p.reads('settings.org.write') ? ownPersonalIdentity({ tenantId: tenant.id, userId: session.userId, role: session.role }) : Promise.resolve(null),
    kybChecksForApplicant(tenant.id),
    tenantAdmission(tenant.id),
  ])
  const latest = checks[0] ?? null
  const line = verificationLine(tenant.kybTier, latest, { sells: false })
  const address = tenant.registeredAddress ?? {}
  const residence = person?.residence ?? tenant.jurisdiction ?? ''

  let details: ReactNode
  if (editing && (mayWrite || impersonated)) {
    details =
      impersonated ?? (
        <div className="pt-4" data-settings-form="personal">
          <PersonalProfileForm
            locale={locale}
            countries={countryOptions(locale)}
            schemes={TAX_ID_SCHEMES.map((x) => ({ value: x, label: o(`profile.personal.taxSchemes.${x}`) }))}
            defaults={{
              legalName: person?.legalName ?? tenant.displayName ?? '',
              dateOfBirth: person?.dateOfBirth ?? '',
              nationality: person?.nationality ?? '',
              line1: address.line1 ?? '',
              line2: address.line2 ?? '',
              city: address.city ?? '',
              postalCode: address.postalCode ?? '',
              residence,
              taxIdScheme: person?.taxIdScheme ?? '',
              taxId: person?.taxId ?? '',
              tradingName: person?.tradingName ?? '',
            }}
            labels={{
              legalName: o('profile.personal.legalName'),
              dob: o('profile.personal.dob'),
              dobInvalid: o('profile.personal.dobInvalid'),
              nationality: o('profile.personal.nationality'),
              address: o('profile.personal.address'),
              addressLine1: o('profile.addressLine1'),
              addressLine2: o('profile.addressLine2'),
              addressCity: o('profile.addressCity'),
              addressPostal: o('profile.addressPostal'),
              residence: o('profile.personal.residence'),
              taxScheme: o('profile.personal.taxScheme'),
              taxId: o('profile.personal.taxId'),
              taxIdHint: o('profile.personal.taxIdHintTr'),
              taxIdInvalid: o('profile.personal.taxIdInvalid'),
              tradingName: o('profile.personal.tradingName'),
              choose: o('profile.personal.choose'),
              required: a('shared.required'),
              submit: o('shell.saveOnly'),
              submitting: o('shell.submitting'),
              saved: o('shell.saved'),
              fallback: o('shell.failed'),
              refusal: p.ctx.refusalLabels,
            }}
          />
        </div>
      )
  } else {
    const taxId = person?.taxId ?? null
    details = (
      <>
        <SettingsRow name="name" label={s('personal.name')} value={person?.legalName ?? tenant.displayName ?? '—'} />
        <SettingsRow name="residence" label={s('personal.residence')} value={residence ? <span title={residence}>{countryName(residence, locale)}</span> : '—'} />
        <SettingsRow name="tax-number" label={s('personal.taxNumber')} value={taxId ? s('personal.taxEnding', { last: taxId.slice(-4) }) : '—'} />
      </>
    )
  }

  // "Your details" is complete: the same DEFINER boolean Home's setup row reads (J30).
  const declared = admission.personalDetails
  const detailsAction = editing && (mayWrite || impersonated) ? (
    <RowLink href={settingsHref('company')} name="cancel">
      {s('cancel')}
    </RowLink>
  ) : mayWrite ? (
    <RowLink href={editHref} name="edit">
      {declared ? s('edit') : c('work.setup.company.action')}
    </RowLink>
  ) : null

  return (
    <div data-settings-body="personal">
      {/* The section's own name is the h2 ("Your details"); the group repeats no heading. */}
      <SettingsGroup name="details" action={detailsAction}>
        {details}
      </SettingsGroup>
      <SettingsGroup name="identity">
        <VerificationRow line={line} latest={latest} action={mayWrite && !editing} personal />
      </SettingsGroup>
      <InvoiceDetails {...p} hidden={editing} personalTaxId={person?.taxIdScheme === 'tr_tckn' ? person.taxId : null} />
    </div>
  )
}

/* ── Invoice details (Round 4 · Part 3, lane L9; 0114) ──────────────────────────────────────

     Invoice details
     ──────────────────────────────────────────────────────────────────────────────
     Tax number             Ending 7890
     Tax office             Kadıköy
     Billing email          ap@northwind.example
     ▸ Change invoice details          (the form, for a seat holding settings.org.write)

   What an invoice addressed to this organisation needs (core.tenant_tax_identity): the tax number and its kind, the
   tax office, the billing email and, folded, the e-Fatura alias. The number shows its last four characters only.
   A Turkish organisation whose invoice waits for these facts reads one sentence saying so, and its fold is open —
   as it is when the person arrives from Home's "Invoice details" row (`from=home` with no form or sheet named).
   A personal account reads its own words (D12, R30: no "company" on a person's screens): the waiting line, and since
   the gate of 18 Oct 2026 the tax office's and the e-invoice address's hints (`*Personal`), which named a company. */
async function InvoiceDetails(p: SettingsSectionProps & { hidden: boolean; personalTaxId?: string | null }) {
  if (p.hidden) return null
  const { tenant, locale } = p
  const [s, a] = await Promise.all([getTranslations('settings'), getTranslations('auth')])
  const mayWrite = p.ctx.can('settings.org.write')
  const [onFile, waiting] = await Promise.all([taxIdentityOf(tenant.id), invoicesWaitingOn(tenant.id)])
  const fromHome = p.q.from === 'home' && p.q.edit === null && p.q.sheet === null
  const declaredTaxId = p.personalTaxId ?? ((tenant.registeredAddress ?? {}) as { taxId?: string }).taxId ?? ''
  const defaultKind = onFile?.taxIdKind ?? (tenant.taxResidency === 'TR' ? (p.audience.personal ? 'tckn' : 'vkn') : tenant.taxResidency === 'US' && !p.audience.personal ? 'ein' : 'other')

  return (
    <>
      <SettingsGroup name="invoice" title={s('invoice.title')}>
        <SettingsRow name="tax-number" label={s('invoice.taxNumber')} value={onFile ? s('invoice.ending', { last: onFile.taxId.slice(-4) }) : '—'} />
        <SettingsRow name="tax-office" label={s('invoice.taxOffice')} value={onFile?.taxOffice ?? '—'} />
        <SettingsRow name="billing-email" label={s('invoice.billingEmail')} value={onFile?.billingEmail ? <span translate="no">{onFile.billingEmail}</span> : '—'} />
      </SettingsGroup>
      {waiting > 0 ? <SettingsNote name="invoice-waiting">{s(p.audience.personal ? 'invoice.waitingPersonal' : 'invoice.waiting')}</SettingsNote> : null}
      {mayWrite ? (
        <div className="border-t border-border py-2.5">
          <Fold name="invoice-details" summary={onFile ? s('invoice.change') : s('invoice.add')} open={fromHome || waiting > 0}>
            <div className="pt-3">
              <TaxIdentityForm
                locale={locale}
                defaults={{
                  taxIdKind: defaultKind,
                  taxId: onFile?.taxId ?? declaredTaxId,
                  taxOffice: onFile?.taxOffice ?? '',
                  einvoiceAlias: onFile?.einvoiceAlias ?? '',
                  billingEmail: onFile?.billingEmail ?? '',
                }}
                labels={{
                  kind: s('invoice.kind'),
                  kinds: TAX_ID_KINDS.map((k) => ({ value: k, label: s(`invoice.kinds.${k}`) })),
                  taxId: s('invoice.taxNumber'),
                  taxIdHint: s('invoice.taxNumberHint'),
                  taxIdInvalid: s('invoice.taxNumberInvalid'),
                  taxOffice: s('invoice.taxOffice'),
                  taxOfficeHint: s(p.audience.personal ? 'invoice.taxOfficeHintPersonal' : 'invoice.taxOfficeHint'),
                  taxOfficeRequired: s('invoice.taxOfficeRequired'),
                  billingEmail: s('invoice.billingEmail'),
                  billingEmailInvalid: s('invoice.billingEmailInvalid'),
                  aliasFold: s('invoice.aliasFold'),
                  alias: s('invoice.alias'),
                  aliasHint: s(p.audience.personal ? 'invoice.aliasHintPersonal' : 'invoice.aliasHint'),
                  aliasInvalid: s('invoice.aliasInvalid'),
                  submit: s('invoice.save'),
                  submitting: a('shared.submitting'),
                  saved: s('invoice.saved'),
                  fallback: a('shared.genericError'),
                  refusal: p.ctx.refusalLabels,
                }}
              />
            </div>
          </Fold>
        </div>
      ) : null}
    </>
  )
}
