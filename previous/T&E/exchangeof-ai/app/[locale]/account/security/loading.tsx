/* L — /account/security (SEC-036): the password and two-step cards, then the sessions list. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <PageSkeleton rows={1} className="mb-6 max-w-[760px]" />
      <PageSkeleton rows={1} className="mb-6 max-w-[760px]" />
      <PageSkeleton rows={3} className="max-w-[760px]" />
    </div>
  )
}
