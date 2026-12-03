/* The Register's small forms: a workload, an attribution rule, generate a report (with the
   signed link shown once and a copy button), request a payout destination change. */
'use client'

import { Banner, FieldError, Labelled, RegisterForm, Submit, inputClass, textareaClass, type BannerLabels } from './form'
import { CopyButton } from './copy-button'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { saveRuleAction, saveWorkloadAction } from '@/lib/actions/register/attribution'
import { requestPayoutChangeAction } from '@/lib/actions/register/payout'
import { generateReportAction } from '@/lib/actions/register/reports'

type Opt = { value: string; label: string }

export function WorkloadForm({ locale, labels }: { locale: 'en' | 'tr'; labels: { key: string; keyHint: string; name: string; team: string; submit: string; submitting: string; banner: BannerLabels } }) {
  return (
    <RegisterForm action={saveWorkloadAction} locale={locale}>
      {(state) => (
        <>
          <Banner
            state={state}
            labels={labels.banner}
            fieldNames={{ key: labels.key, displayName: labels.name, team: labels.team }}
            anchors={{ key: 'wl-key', displayName: 'wl-name', team: 'wl-team' }}
          />
          <div className="grid gap-x-4 sm:grid-cols-3">
            <Labelled id="wl-key" label={labels.key} hint={labels.keyHint}><input id="wl-key" name="key" className={inputClass} required /><FieldError state={state} name="key" /></Labelled>
            <Labelled id="wl-name" label={labels.name}><input id="wl-name" name="displayName" className={inputClass} required /><FieldError state={state} name="displayName" /></Labelled>
            <Labelled id="wl-team" label={labels.team}><input id="wl-team" name="team" className={inputClass} /></Labelled>
          </div>
          <Submit label={labels.submit} pendingLabel={labels.submitting} size="sm" />
        </>
      )}
    </RegisterForm>
  )
}

export function RuleForm({ locale, workloads, fields, labels }: { locale: 'en' | 'tr'; workloads: Opt[]; fields: Opt[]; labels: { seq: string; field: string; value: string; workload: string; team: string; submit: string; submitting: string; banner: BannerLabels } }) {
  return (
    <RegisterForm action={saveRuleAction} locale={locale}>
      {(state) => (
        <>
          <Banner
            state={state}
            labels={labels.banner}
            fieldNames={{ seq: labels.seq, field: labels.field, value: labels.value, workloadKey: labels.workload, team: labels.team }}
            anchors={{ seq: 'rl-seq', field: 'rl-field', value: 'rl-value', workloadKey: 'rl-workload', team: 'rl-team' }}
          />
          <div className="grid gap-x-4 sm:grid-cols-5">
            <Labelled id="rl-seq" label={labels.seq}><input id="rl-seq" name="seq" inputMode="numeric" className={inputClass} required /><FieldError state={state} name="seq" /></Labelled>
            <Labelled id="rl-field" label={labels.field}>
              <select id="rl-field" name="field" className={inputClass}>{fields.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</select>
            </Labelled>
            <Labelled id="rl-value" label={labels.value}><input id="rl-value" name="value" className={inputClass} required /><FieldError state={state} name="value" /></Labelled>
            <Labelled id="rl-workload" label={labels.workload}>
              <select id="rl-workload" name="workloadKey" className={inputClass}>{workloads.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}</select>
            </Labelled>
            <Labelled id="rl-team" label={labels.team}><input id="rl-team" name="team" className={inputClass} /></Labelled>
          </div>
          <Submit label={labels.submit} pendingLabel={labels.submitting} size="sm" />
        </>
      )}
    </RegisterForm>
  )
}

export function GenerateReportForm({ locale, kinds, labels }: { locale: 'en' | 'tr'; kinds: Opt[]; labels: { kind: string; submit: string; submitting: string; link: string; copy: string; copied: string; once: string; banner: BannerLabels } }) {
  return (
    <RegisterForm action={generateReportAction} locale={locale}>
      {(state) => (
        <>
          <Banner state={state} labels={labels.banner} fieldNames={{ kind: labels.kind }} anchors={{ kind: 'rp-kind' }} />
          {/* The refusal's sentence is the banner above; the loader's reason code is one step
              away (Wave 1: a code on screen lives in a fold). */}
          {state.status === 'refused' && state.detail ? (
            <Fold summary={labels.banner.refusal.label} className="-mt-2 mb-4 text-caption">
              <p className="m-0" data-recon-blocked>
                <code>{state.detail}</code>
              </p>
            </Fold>
          ) : null}
          {state.status === 'ok' && state.detail ? (
            <div className="r mb-4 border border-border px-3 py-2 text-caption" data-signed-link>
              <p className="m-0 mb-1 text-muted-foreground">{labels.link} · {labels.once}</p>
              <p className="m-0 flex flex-wrap items-center gap-2">
                <InlineLink native href={state.detail} className="break-all" arrow="↗" data-report-url>{state.detail}</InlineLink>
                <CopyButton value={state.detail} label={labels.copy} copiedLabel={labels.copied} />
              </p>
            </div>
          ) : null}
          <div className="flex flex-wrap items-end gap-3">
            <Labelled id="rp-kind" label={labels.kind}>
              <select id="rp-kind" name="kind" defaultValue="monthly" className={inputClass}>{kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select>
            </Labelled>
            <div className="mb-4"><Submit label={labels.submit} pendingLabel={labels.submitting} /></div>
          </div>
        </>
      )}
    </RegisterForm>
  )
}

/* The request names the account it replaces (Wave 0, 24 Sep 2026): the action checks the id
   is one of this organisation's ACTIVE accounts, and compliance applies the request to that
   account and to no other. One account is a hidden field; more than one is a choice. */
export function PayoutChangeForm({ locale, countries, accounts, defaults, labels }: { locale: 'en' | 'tr'; countries: Opt[]; accounts: Opt[]; defaults: { holder: string; jurisdiction: string }; labels: { account: string; holder: string; holderHint: string; country: string; reference: string; referenceHint: string; note: string; submit: string; submitting: string; banner: BannerLabels } }) {
  const only = accounts.length === 1 ? accounts[0] : null
  return (
    <RegisterForm action={requestPayoutChangeAction} locale={locale} hidden={only ? { accountId: only.value } : undefined}>
      {(state) => (
        <>
          <Banner
            state={state}
            labels={labels.banner}
            fieldNames={{ accountId: labels.account, accountHolderName: labels.holder, bankJurisdiction: labels.country, accountReference: labels.reference, note: labels.note }}
            anchors={{ accountId: 'pc-account', accountHolderName: 'pc-holder', bankJurisdiction: 'pc-country', accountReference: 'pc-ref', note: 'pc-note' }}
          />
          <div className="grid gap-x-4 sm:grid-cols-3">
            {only ? null : (
              <Labelled id="pc-account" label={labels.account} wide>
                <select id="pc-account" name="accountId" className={inputClass} required>{accounts.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
                <FieldError state={state} name="accountId" />
              </Labelled>
            )}
            <Labelled id="pc-holder" label={labels.holder} hint={labels.holderHint}><input id="pc-holder" name="accountHolderName" defaultValue={defaults.holder} className={inputClass} required /><FieldError state={state} name="accountHolderName" /></Labelled>
            <Labelled id="pc-country" label={labels.country}>
              <select id="pc-country" name="bankJurisdiction" defaultValue={defaults.jurisdiction} className={inputClass}>{countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
            </Labelled>
            <Labelled id="pc-ref" label={labels.reference} hint={labels.referenceHint}><input id="pc-ref" name="accountReference" className={inputClass} required /><FieldError state={state} name="accountReference" /></Labelled>
            <Labelled id="pc-note" label={labels.note} wide><textarea id="pc-note" name="note" className={textareaClass} /></Labelled>
          </div>
          <Submit label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </RegisterForm>
  )
}
