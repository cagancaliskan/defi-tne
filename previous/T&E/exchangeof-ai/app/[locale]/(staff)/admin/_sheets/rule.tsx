/* Admin › Rules › one instrument rule (`?sheet=rule&id=`; Wave 6, W6-L3, 26 Sep 2026;
   w6-staff-merges.md §6.11).

     ┌ Azure PTU · West Europe ─────────────────────────────────── × ┐
     │ Provider         Microsoft Azure
     │ How it trades    the desk negotiates each transfer by hand
     │ Provider's part  each transfer needs the provider's written yes
     │ In force since   1 Aug 2026
     │ The current rule closes today and a new one starts. Past transfers keep the old rule.
     │ [ Change how it is priced… ]  → price mode · provider's part · [Change mode]
     └────────────────────────────────────────────────────────────────┘

   The rule in words (the codes in `title` and `data-code`), and its one act: "Change how it is
   priced…", which says first what happens — the current row closes and a successor starts, so
   every past transfer keeps the rule it was screened under (`changeInstrumentModeAction`,
   bitemporal, SEC-041) — then asks for the new price mode and the provider's part. A
   STANDARDISED rule is chosen with counsel: no form, one sentence saying so.

   The page has gated `sheet=rule`'s own rule (`admin.instruments`) before this renders; the rule
   is the current row the page already read, handed in. A row that is not current, or an id that
   is no rule's, is "not found".

   ADD INSTRUMENT RULE (`?sheet=new-rule`; Round 3 · Stage 6, plan Part 4d). <AdminNewRuleSheet>
   is a flow sheet over the Instrument rules view: provider · instrument · region · data class ·
   price mode · unit · minimum lot · divisible, and one button (`addInstrumentRuleAction`). It
   trades as an assignment — the one market form this editor offers. A rule already in force for
   the same provider, instrument, region and data class is refused (`rule_exists`): change it with
   "Change how it is priced…" instead. The 21st.dev catalog was searched ("create organization
   form in a side sheet") — the results are the stock shadcn Sheet with labelled inputs, which
   <RouteSheet> already is; nothing was installed. */
import { getTranslations } from 'next-intl/server'

import { AdminForm, SubmitButton } from '@/components/admin/admin-form'
import { adminFormLabels } from '@/components/admin/form-labels'
import { gloss } from '@/components/admin/glosses'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { EmptyState } from '@/components/app/empty-state'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { Stamp } from '@/components/figure/stamp'
import type { Locale } from '@/i18n/routing'
import { Input } from '@/components/ui/input'
import { INSTRUMENT_KIND, PROVIDER_KIND } from '@/domain/enums'
import { addInstrumentRuleAction, changeInstrumentModeAction } from '@/lib/actions/admin/instruments'
import type { InstrumentRuleRow } from '@/lib/queries/admin/instruments'
import { providerLabel, regionLabel } from '@/lib/ui/labels'

const PRICE_MODES = ['desk', 'rfq', 'posted'] as const
const DEPTHS = ['consented', 'partner', 'native'] as const

/** The native select's look: the admin forms' own (they post without JavaScript). */
const SELECT = 'r border border-border bg-background px-2 py-1.5 text-footnote'

/** An instrument's name (`market-common.instrument.*`), the code when it has none yet. */
export function instrumentWord(rt: unknown, code: string): string {
  const t = rt as { (key: string): string; has: (key: string) => boolean }
  const key = `market-common.instrument.${code}`
  return t.has(key) ? t(key) : code
}

export async function AdminRuleSheet({
  locale,
  id,
  rule,
  closeHref,
  selfHref,
}: {
  locale: Locale
  id: string
  /** The CURRENT rule with this id, or null. */
  rule: InstrumentRuleRow | null
  closeHref: string
  selfHref: string
}) {
  const [t, c, rt] = await Promise.all([getTranslations('admin'), getTranslations('common'), getTranslations()])
  const title = rule ? `${instrumentWord(rt, rule.instrument)} · ${regionLabel(rt, rule.region)}` : t('rules.title')
  const formLabels = rule && rule.marketForm !== 'standardised' ? await adminFormLabels(locale, selfHref) : null

  return (
    <RouteSheet kind="rule" id={id} closeHref={closeHref} title={title} description={t('rules.views.instruments')} descriptionHidden closeLabel={c('sheet.close')}>
      {!rule ? (
        <EmptyState sentence={t('shared.notFound')} />
      ) : (
        <div className="flex flex-col gap-5" data-admin-rule-sheet={rule.id} data-template="record">
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              { label: rt('register.form.field.provider'), value: <span title={rule.provider} data-code={rule.provider}>{providerLabel(rt, rule.provider)}</span> },
              { label: t('rules.col.howItTrades'), value: <span title={`${rule.marketForm} · ${rule.priceMode}`} data-code={rule.priceMode}>{gloss(t, 'priceMode', rule.priceMode)}</span> },
              { label: t('instruments.integrationDepth'), value: <span title={rule.integrationDepth} data-code={rule.integrationDepth}>{gloss(t, 'integrationDepth', rule.integrationDepth)}</span> },
              { label: t('rules.col.inForceSince'), value: rule.effectiveFrom ? <Stamp iso={rule.effectiveFrom} mode="date" /> : '—' },
            ]}
          />

          {rule.marketForm === 'standardised' || !formLabels ? (
            <p className="m-0 text-footnote text-muted-foreground" data-sheet-nothing="">
              {t('instruments.standardisedNote')}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
                {t('rules.changeExplain')}
              </p>
              <AdminForm action={changeInstrumentModeAction} hidden={{ ruleId: rule.id }} labels={formLabels}>
                <ConfirmSubmit tone="default" testId={`change-rule-${rule.id}`} labels={{ title: t('rules.change'), consequence: t('rules.changeExplain'), trigger: t('rules.change'), cancel: t('shared.cancel') }}>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
                      {t('instruments.priceMode')}
                      <select name="priceMode" defaultValue={rule.priceMode} className={SELECT}>
                        {PRICE_MODES.map((m) => (
                          <option key={m} value={m}>
                            {gloss(t, 'priceMode', m)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
                      {t('instruments.integrationDepth')}
                      <select name="integrationDepth" defaultValue={rule.integrationDepth} className={SELECT}>
                        {DEPTHS.map((d) => (
                          <option key={d} value={d}>
                            {gloss(t, 'integrationDepth', d)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <SubmitButton label={t('instruments.changeMode')} pendingLabel={t('shared.submitting')} size="sm" />
                </ConfirmSubmit>
              </AdminForm>
            </div>
          )}
        </div>
      )}
    </RouteSheet>
  )
}

/** "Add instrument rule" — a new rule in force from now, traded as an assignment. */
export async function AdminNewRuleSheet({ locale, closeHref, selfHref }: { locale: Locale; closeHref: string; selfHref: string }) {
  const [t, c, rt] = await Promise.all([getTranslations('admin'), getTranslations('common'), getTranslations()])
  const formLabels = await adminFormLabels(locale, selfHref, { remedy: null })
  const title = t('rules.add.title')
  const field = 'grid grid-cols-1 gap-1 text-caption text-muted-foreground'
  return (
    <RouteSheet kind="new-rule" id="" closeHref={closeHref} title={title} description={t('rules.views.instruments')} descriptionHidden closeLabel={c('sheet.close')}>
      <div data-template="flow" data-admin-sheet="new-rule">
        <AdminForm action={addInstrumentRuleAction} labels={formLabels}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={field}>
              {rt('register.form.field.provider')}
              <select name="provider" required className={SELECT}>
                {PROVIDER_KIND.filter((p) => p !== 'manual_csv').map((p) => (
                  <option key={p} value={p}>
                    {providerLabel(rt, p)}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              {rt('register.form.field.instrument')}
              <select name="instrument" required className={SELECT}>
                {INSTRUMENT_KIND.map((i) => (
                  <option key={i} value={i}>
                    {instrumentWord(rt, i)}
                  </option>
                ))}
              </select>
            </label>
            <div className={field}>
              <label htmlFor="new-rule-region">{rt('register.form.field.region')}</label>
              <Input id="new-rule-region" name="region" required defaultValue="global" autoComplete="off" spellCheck={false} />
            </div>
            <div className={field}>
              <label htmlFor="new-rule-class">{rt('register.form.field.dataClass')}</label>
              <Input id="new-rule-class" name="dataClass" required defaultValue="D2" autoComplete="off" spellCheck={false} />
            </div>
            <label className={field}>
              {t('instruments.priceMode')}
              <select name="priceMode" defaultValue="desk" className={SELECT}>
                {PRICE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {gloss(t, 'priceMode', m)}
                  </option>
                ))}
              </select>
            </label>
            <div className={field}>
              <label htmlFor="new-rule-unit">{t('rules.add.unit')}</label>
              <Input id="new-rule-unit" name="unit" required maxLength={32} autoComplete="off" spellCheck={false} />
            </div>
            <div className={field}>
              <label htmlFor="new-rule-lot">{t('rules.add.minLot')}</label>
              <Input id="new-rule-lot" name="minLot" inputMode="decimal" autoComplete="off" />
            </div>
            <label className="flex items-center gap-2 self-end pb-1.5 text-footnote">
              <input type="checkbox" name="divisible" />
              {t('rules.add.divisible')}
            </label>
          </div>
          <div>
            <SubmitButton label={t('rules.add.submit')} pendingLabel={t('shared.submitting')} />
          </div>
        </AdminForm>
      </div>
    </RouteSheet>
  )
}
