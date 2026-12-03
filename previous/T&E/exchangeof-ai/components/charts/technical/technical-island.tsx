'use client'
/* <TechnicalIsland> — the Technical chart's client island (spec §1.2, §3.3).

   The engine (lightweight-charts, ~62 KB gzip) is reached ONLY through the dynamic import below,
   with `ssr: false`: a reader who never opens Technical never downloads it, the server never
   evaluates it ("window is not defined" cannot happen), and nothing outside
   components/charts/technical/** imports it (tests/perimeter/charts-engine-imports.test.ts). The
   skeleton holds the workspace's geometry until the chunk arrives.

   If the island throws, the error boundary draws one line — `charts.states.failed`, "The chart
   didn't load. The simple chart shows every published day." — and the mode link to Simple, whose
   server table is the accessible twin (§6). Technical draws no table of its own under the island
   (the page gives it the whole screen), so the line points to the one that exists rather than
   saying "below". The boundary has no retry loop: a chart that failed once fails the same way
   again. */
import dynamic from 'next/dynamic'
import { Component, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { ChartLink } from '../chart-link'
import type { TechnicalProps } from './props'
import { TechnicalSkeleton } from './skeleton'

export type { TechnicalLabels, TechnicalProps } from './props'

const Workspace = dynamic(() => import('./workspace').then((m) => m.Workspace), { ssr: false, loading: () => <TechnicalSkeleton /> })

function Failed({ hrefBase, view }: Pick<TechnicalProps, 'hrefBase' | 'view'>) {
  const t = useTranslations('charts')
  return (
    <p data-chart-failed role="status" className="px-3 py-2 text-footnote text-muted-foreground">
      {t('states.failed')} <ChartLink to="simple" hrefBase={hrefBase} view={view} label={t('mode.toSimple')} />
    </p>
  )
}

class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function TechnicalIsland(props: TechnicalProps) {
  return (
    <Boundary fallback={<Failed hrefBase={props.hrefBase} view={props.view} />}>
      <Workspace {...props} />
    </Boundary>
  )
}
