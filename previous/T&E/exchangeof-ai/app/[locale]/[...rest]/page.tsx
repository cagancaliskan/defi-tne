/* Anything under a valid locale that no package has built yet is a 404, rendered by
   app/[locale]/not-found.tsx in the right language. */
import { notFound } from 'next/navigation'

export default function CatchAll() {
  notFound()
}
