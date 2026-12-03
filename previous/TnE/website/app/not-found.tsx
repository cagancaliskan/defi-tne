import Link from 'next/link'
import { Section, Masthead } from '@/components/section'

export const dynamic = 'force-static'

/* Not cute. A 404 that makes a joke is a 404 written by someone who has not considered
   that the person reading it followed a link from a document they are trying to check. */
export default function NotFound() {
  return (
    <>
      <Masthead items={['404', 'No such page']} />
      <Section n="404" label="No such page" rule={false}>
        <p className="lede max-w-[38ch] text-[clamp(18px,2.4vw,21px)] leading-[1.55]">
          There is nothing at this address.
        </p>
        <p>
          If you followed a link from something we published, that is our error and we would
          like to know — <a href="mailto:hello@exchangeof.ai">hello@exchangeof.ai</a>. Every
          figure we publish is meant to stay reachable at the address it was published at.
        </p>
        <ul className="mt-7 list-none border-t border-[var(--color-line)] p-0 font-[family-name:var(--font-data)] text-[12.5px]">
          {[
            ['/', 'Home'],
            ['/method', 'Method — how a figure here is produced'],
            ['/notes', 'Notes'],
            ['/security', 'Security'],
            ['/legal', 'Legal'],
          ].map(([href, label]) => (
            <li key={href} className="border-b border-[var(--color-hair)] py-3">
              <Link href={href}>{label}</Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}
