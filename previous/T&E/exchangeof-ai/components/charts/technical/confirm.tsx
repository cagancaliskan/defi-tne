'use client'
/* The two confirms a reader meets in the workspace (spec §3.3.7, §3.3.9): Reset chart ("Reset this
   chart to its defaults? Its drawings are removed.") and Remove drawings. A stock Dialog with the
   house confirm: the stock `default` Button confirms, `outline` cancels — house code never renders
   the stock `destructive` variant (debt #41). Removing drawings can be undone; a reset clears the
   layout kept on this device. No trigger of its own: on close, focus goes back to what asked
   (workspace.tsx `focus.restore`), never to <body>. */
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useWorkspace } from './context'

export function ConfirmReset({ open, what, onCancel, onConfirm }: { open: boolean; what: 'reset' | 'drawings' | null; onCancel: () => void; onConfirm: () => void }) {
  const { focus, t } = useWorkspace()
  const title = what === 'drawings' ? t('draw.removeAll') : t('toolbar.reset')
  const body = what === 'drawings' ? t('draw.removeAllConfirm') : t('toolbar.resetConfirm')
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? null : onCancel())}>
      <DialogContent showCloseButton={false} onCloseAutoFocus={focus.restore}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t('draw.cancel')}
          </Button>
          <Button onClick={onConfirm} data-confirm={what ?? undefined}>
            {title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
