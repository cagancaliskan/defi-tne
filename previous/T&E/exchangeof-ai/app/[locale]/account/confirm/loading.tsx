/* L — /account/confirm (SEC-011): one short form. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <PageSkeleton rows={2} className="max-w-[420px]" />
    </div>
  )
}
