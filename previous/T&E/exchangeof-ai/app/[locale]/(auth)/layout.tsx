/* The signed-out route group. No shell: no area switcher to offer, no organisation to
   switch to, and a chrome that implies an application you are not yet inside is a lie the
   page tells before the form does. The frame is <AuthCard>. */
import type { ReactNode } from 'react'
import { setRequestLocale } from 'next-intl/server'

export default async function AuthLayout({ children, params }: LayoutProps<'/[locale]'>): Promise<ReactNode> {
  const { locale } = await params
  setRequestLocale(locale)
  return children
}
