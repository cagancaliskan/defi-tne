/* Providers › People who can consent › "Add a person" — `/desk/providers?view=people&sheet=new-person
   [&provider=<code>]` (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.3; BUILD-SPEC-W3-7 V17).

   The existing `NewAuthorityForm` — the channel-evidence upload included — in a sheet, instead of a
   panel always open above the register. Its read rule is the register's write verb (`QUERY_READ`
   sheet=new-person: `desk.authority.write`). Opened from a provider's sheet it arrives with that
   provider filled in. The person is born unconfirmed (SEC-006): the row appears in the view as
   "Needs a second person", and someone else confirms it. */
import { getTranslations } from 'next-intl/server'

import { NewAuthorityForm } from '@/components/desk/admin-forms'
import { deskFieldLabels } from '@/components/desk/table-labels'
import { PROVIDER_KIND } from '@/domain/enums'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import type { DeskPageSheetProps } from './types'

export async function NewPersonSheet({ p, provider }: { p: DeskPageSheetProps; provider: string | null }) {
  const [t, labels, fields] = await Promise.all([getTranslations('desk'), sheetFormLabels(), deskFieldLabels()])
  const title = t('providers.people.add')
  const known = provider !== null && (PROVIDER_KIND as readonly string[]).includes(provider) ? provider : undefined
  return (
    <DeskSheetFrame p={p} kind="new-person" title={title} description={t('providers.views.people')}>
      <div data-template="flow" data-desk-sheet="new-person">
        <NewAuthorityForm labels={{ ...labels, newAuthority: title, channelEvidence: t('authorities.channelEvidence') }} fields={fields} provider={known} doneHref={p.closeHref} />
      </div>
    </DeskSheetFrame>
  )
}
