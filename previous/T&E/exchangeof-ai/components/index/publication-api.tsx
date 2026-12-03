/* <PublicationApi> — the publication API, as Index › Rules › "Publication API" (Wave 6, W6-L4, 26 Sep
   2026; w6-staff-merges.md §6.17). Moved from /index/api-docs, which lands on `?open=api` at W6-R.

   The free current-day headline, the licensed history and the restatement feed (05 §5). Field names
   and example bodies are machine identifiers and are the same in both locales; the explanations are
   translated. The three endpoints are rows of a fact list — the path a caller types, what it returns
   and its tier chip — and the example and refusal bodies sit in the house code block. */
import { getTranslations } from 'next-intl/server'

import { CodeBlock } from '@/components/app/code-block'
import { KeyValueList } from '@/components/app/key-value-list'
import { StateChip } from '@/components/figure/state-chip'
import { routes } from '@/lib/routes'

const POINT_FIELDS = ['series', 'as_of', 'revision_no', 'value', 'unit', 'currency', 'tier_composition_pct', 'contributor_count', 'n_tx', 'n_pairs', 'flagged', 'flag_reason', 'label', 'attribution', 'methodology_version', 'observed_at', 'revised_at', 'series_state'] as const

const EXAMPLE = [
  '{',
  '  "series": "TE.openai_gc.us-east.D2.6-12",',
  '  "as_of": "<YYYY-MM-DD>",',
  '  "revision_no": 0,',
  '  "value": "<decimal string, full stored precision>",',
  '  "unit": "per_unit",',
  '  "currency": "USD",',
  '  "tier_composition_pct": { "desk_brokered": "<decimal string>" },',
  '  "contributor_count": "<integer>",',
  '  "n_tx": "<integer>",',
  '  "n_pairs": "<integer>",',
  '  "flagged": false,',
  '  "label": "index",',
  '  "attribution": { "pricing": "<decimal>", "mix": "<decimal>", "composition": "<decimal>" },',
  '  "methodology_version": "ref-v0",',
  '  "observed_at": "<ISO 8601 Z>"',
  '}',
].join('\n')

export async function PublicationApi() {
  const t = await getTranslations('index')
  const copy = { copy: t('api.copy'), copied: t('api.copied') }
  const path = (p: string) => (
    <code translate="no" className="text-caption">
      {p}
    </code>
  )
  return (
    <div className="flex flex-col gap-4" data-publication-api="">
      <KeyValueList
        bordered={false}
        items={[
          {
            label: path(routes.outside.indexPoint('{series}', '{date}')),
            value: (
              <span className="flex flex-wrap items-center gap-2">
                {t('api.point')} <StateChip code="free" gloss={t('api.tierFree')} />
              </span>
            ),
          },
          {
            label: path(routes.outside.indexHistory('{series}')),
            value: (
              <span className="flex flex-wrap items-center gap-2">
                {t('api.history')} <StateChip code="licence_required" gloss={t('api.tierLicensed')} />
              </span>
            ),
          },
          {
            label: path(routes.outside.indexRestatements),
            value: (
              <span className="flex flex-wrap items-center gap-2">
                {t('api.restatements')} <StateChip code="public" gloss={t('api.tierPublic')} />
              </span>
            ),
          },
        ]}
      />
      <KeyValueList bordered={false} items={POINT_FIELDS.map((f) => ({ label: path(f), value: t(`api.field.${f}`) }))} />
      <p className="m-0 text-footnote text-muted-foreground">{t('api.exampleLede')}</p>
      <CodeBlock code={EXAMPLE} name="GET /api/v1/index/{series}/{date}" labels={copy} />
      <p className="m-0 text-footnote text-muted-foreground">{t('api.refusalLede')}</p>
      {/* The head names the response the way the example names its request: a protocol identifier,
          the same in both locales. */}
      <CodeBlock code={'{ "error": "licence_required", "rule": "05 §5 …", "methodology_version": "…", "tiers": [ … ], "status": "later" }'} name="HTTP 402" labels={copy} />
    </div>
  )
}
