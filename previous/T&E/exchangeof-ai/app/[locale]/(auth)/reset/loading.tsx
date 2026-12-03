/* L — /reset, the old-link safety net (SEC-003): one sentence and one link, or a redirect. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <PageSkeleton rows={1} className="max-w-[440px]" />
    </div>
  )
}
