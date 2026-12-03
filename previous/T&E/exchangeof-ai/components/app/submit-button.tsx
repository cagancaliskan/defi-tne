'use client'
/* <SubmitButton> — one appearance for "commit this form".

   There were eight. The 232-character accent-outline class string below was pasted
   byte-identical into four files — components/{desk/desk-form,admin/admin-form,
   provider/provider-form,compliance/compliance-form}.tsx — and had already begun to drift
   in the copies that were edited (one dropped `self-start`, one invented a 10.5px type
   size). A fifth, components/auth/form-parts.tsx, used the design-system <Button> at `lg`.
   Sixteen page-level strings hand-rolled their own on top of that.

   So a signing officer submitting an RFQ pressed a solid filled control; the same person on
   /onboarding/kyb pressed a solid full-width one; an ops_admin on /admin/users pressed a
   hollow outlined uppercase mono one; a compliance officer on /compliance/halts pressed a
   hollow outlined one of a different width. Four screens, four unrelated-looking controls,
   all meaning the same thing. Nothing in the interface taught what a button is, so nothing
   could be skimmed — which is most of why the product could not be read at a glance.

   This is <Button> and nothing else, so a retune of the primitive reaches every form. Two
   sizes only: `default` for a page action, `sm` for one inside a row. */
import { useFormStatus } from 'react-dom'

import { Button } from '@/components/ui/button'

export function SubmitButton({
  label,
  pendingLabel,
  variant = 'default',
  size = 'default',
  full = false,
  form,
  className,
}: {
  label: string
  pendingLabel: string
  /** `outline` for a secondary commit. An action that destroys goes through
   *  `<ConfirmSubmit>`; its confirming submit is `default` (debt #41, 24 Sep 2026). */
  variant?: 'default' | 'outline' | 'secondary' | 'ghost'
  /** `default` for a page action, `sm` inside a table row. Nothing else. */
  size?: 'default' | 'sm'
  /** The auth forms are a single column and their submit fills it. */
  full?: boolean
  /** The id of the form this submits when it is drawn outside it — a sheet's footer strip
   *  (<SheetFooter>, components/app/route-sheet.tsx). `useFormStatus` still reads that form's
   *  pending state: the button is its child in the React tree, wherever the portal puts it. The
   *  strip lays the button out itself (right on a desktop, full width on a phone), so no
   *  `self-start`. */
  form?: string
  className?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button
      type="submit"
      form={form}
      variant={variant}
      size={size}
      disabled={pending}
      aria-busy={pending}
      className={[full ? 'w-full' : form ? null : 'self-start', className].filter(Boolean).join(' ')}
    >
      {pending ? pendingLabel : label}
    </Button>
  )
}
