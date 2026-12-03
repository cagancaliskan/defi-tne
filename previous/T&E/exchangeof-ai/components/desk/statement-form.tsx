'use client'
/* The one button of the Broker statement sheet: the desk lead signs the standing statement
   (lib/actions/desk/standing-statement-action.ts). The house form, unchanged: idempotency key,
   refusal in place, "Recorded." and the sheet's own address once it goes through. */
import { DeskForm, SubmitButton, type DeskFormLabels } from '@/components/desk/desk-form'
import { signBrokerStatementAction } from '@/lib/actions/desk/standing-statement-action'

export function SignStatementForm({ labels, doneHref }: { labels: DeskFormLabels & { sign: string; signing: string }; doneHref: string }) {
  return (
    <DeskForm action={signBrokerStatementAction} labels={labels} doneHref={doneHref}>
      {() => <SubmitButton label={labels.sign} pendingLabel={labels.signing} />}
    </DeskForm>
  )
}
