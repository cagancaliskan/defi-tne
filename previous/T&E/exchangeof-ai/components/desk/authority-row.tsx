'use client'
/* The two row actions of Providers › People who can consent (Wave 6, W6-L1, 26 Sep 2026;
   w6-staff-merges.md §6.3; BUILD-SPEC-W3-7 §8.3, V16, V17).

   <AuthorityConfirm> — "Confirm…" on a row that needs a second person, never drawn for the person
   who added it (the action refuses them too, `authority_second_person`). It opens a CONTROLLED
   <ConfirmSubmit> that shows what the second person is confirming, so nobody confirms blind
   (SECURITY-R2 SEC2-003 / TCD-1):

     Confirm Selin Aydın for Microsoft Azure?
     The desk may then send consent letters to this person.
     Letters go to selin.aydin@microsoft.example.
     This address is not on a known Microsoft Azure domain.      (only when it is not)
     Open the evidence →                                         (the audited download)
                                                  [ Confirm ]  Cancel

   It posts the page's fingerprint of what it drew (`authorityFingerprint`): an entry changed since
   is refused `authority_changed`, and a confirm before this person opened the evidence is refused
   `evidence_not_opened`. Both are told in words inside the form, where the reader is (the house
   <Banner>), and the box stays open on its lines. A confirm needs a fresh "Confirm it's you"
   (step-up): that refusal's way on is "Confirm it's you first", back to this very view (V17).
   Once it goes through, the form says "Recorded." and the view is drawn again (`router.refresh()`).

   <PersonMore> — "⋯" on a confirmed row, holding "Deactivate…", the one rare act, in destructive
   ink; it asks inside its own confirm before it takes the name off the register. */
import { MoreHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useRouter } from '@/i18n/navigation'
import { confirmAuthorityAction, deactivateAuthorityAction } from '@/lib/actions/desk/authorities'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'

/** "Recorded." in place, and the view drawn again from the server: the row now reads Confirmed
 *  (or leaves the list), and nothing else on the page moves. */
function Recorded({ status }: { status: string }) {
  const router = useRouter()
  useEffect(() => {
    router.refresh()
  }, [router])
  return (
    <p role="status" className="m-0 text-footnote text-foreground" data-recorded="">
      {status}
    </p>
  )
}

type L = DeskFormLabels & { submitting: string; cancel: string }

export type AuthorityConfirmLabels = L & {
  /** "Confirm…" */
  trigger: string
  /** "Confirm {person} for {provider}?" */
  title: string
  /** "The desk may then send consent letters to this person." */
  consequence: string
  /** "Confirm" */
  submit: string
  /** "Open the evidence" */
  evidence: string
  /** The evidence file's name, when none is attached yet. */
  channelEvidence: string
}

export function AuthorityConfirm({
  authorityId,
  fingerprint,
  letterTo,
  domainUnknown,
  evidenceHref,
  needsEvidence,
  labels,
}: {
  authorityId: string
  /** `authorityFingerprint` of the row as drawn. */
  fingerprint: string
  /** "Letters go to {email}.", or null when the entry has no address. */
  letterTo: string | null
  /** "This address is not on a known {provider} domain.", or null. */
  domainUnknown: string | null
  /** The locale-prefixed audited download, or null when no evidence is attached yet. */
  evidenceHref: string | null
  /** No evidence on file: the confirmer attaches it (their own document). */
  needsEvidence: boolean
  labels: AuthorityConfirmLabels
}) {
  const [asking, setAsking] = useState(false)
  return (
    <DeskForm action={confirmAuthorityAction} hidden={{ authorityId, fingerprint }} labels={labels} onDone={() => <Recorded status={labels.done} />}>
      {() => (
        <div className="flex flex-col items-start gap-2" data-authority-confirm={authorityId}>
          {!asking ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setAsking(true)} data-confirm-open="">
              {labels.trigger}
            </Button>
          ) : null}
          <ConfirmSubmit
            tone="default"
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.title, consequence: labels.consequence, trigger: labels.trigger, cancel: labels.cancel }}
          >
            <div className="flex basis-full flex-col items-start gap-1.5 pb-1 text-footnote">
              {letterTo ? (
                <p className="m-0 [overflow-wrap:anywhere]" data-letter-to="">
                  {letterTo}
                </p>
              ) : null}
              {domainUnknown ? (
                <p className="m-0 text-muted-foreground" data-domain-unknown="">
                  {domainUnknown}
                </p>
              ) : null}
              {evidenceHref ? (
                /* A file, not a page: a native `<a download>` in <InlineLink>'s own words-and-arrow
                   form (InlineLink takes no `download`). */
                <a href={evidenceHref} download className="rounded-sm font-medium text-foreground transition-colors hover:bg-muted" data-open-evidence="">
                  {labels.evidence}&nbsp;<span aria-hidden="true">→</span>
                </a>
              ) : null}
              {needsEvidence ? <input name="channelEvidence" type="file" required aria-label={labels.channelEvidence} className="max-w-full text-footnote file:mr-2" /> : null}
            </div>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} size="sm" />
          </ConfirmSubmit>
        </div>
      )}
    </DeskForm>
  )
}

export type PersonMoreLabels = L & {
  /** The ⋯ trigger's accessible name. */
  more: string
  /** "Deactivate…" */
  deactivate: string
  /** "Deactivate" */
  submit: string
  confirmTitle: string
  confirmConsequence: string
}

export function PersonMore({ authorityId, labels }: { authorityId: string; labels: PersonMoreLabels }) {
  const [asking, setAsking] = useState(false)
  return (
    <DeskForm action={deactivateAuthorityAction} hidden={{ authorityId }} labels={labels} onDone={() => <Recorded status={labels.done} />}>
      {() => (
        <div className="flex flex-col items-end gap-2" data-person-more={authorityId}>
          {!asking ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={labels.more} title={labels.more} data-more-menu="">
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setAsking(true)} data-deactivate="">
                  {labels.deactivate}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <ConfirmSubmit
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.deactivate, cancel: labels.cancel }}
          >
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} size="sm" />
          </ConfirmSubmit>
        </div>
      )}
    </DeskForm>
  )
}
