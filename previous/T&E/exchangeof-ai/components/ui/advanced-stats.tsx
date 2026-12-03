'use client'
/* `uilayout.contact/advanced-stats`, installed from 21st.dev.

   ONE NAMED DEVIATION FROM RULE 6, taken by the founder on 20 Sep 2026: a dark arm.

   The file shipped light-only — `bg-white`, `bg-zinc-50/100/200/400/500/800/900`,
   `hover:bg-emerald-50`, `hover:bg-rose-50`, and `#FCA070` for the chart series, with no
   `dark:` variant anywhere and no theme variable except inside `ChartContainer`. This
   app's default theme is dark (`lib/theme.ts:24`), so installed literally it renders a
   white slab in a dark product — not a difference of taste, a component that does not
   work here. ui-rules §5 says to stop and name the gate rather than hand-roll a
   replacement; this is that stop, and the founder's answer was to add the missing arm.

   WHAT CHANGED: `dark:` variants only, and the series colour. Every light value is the
   author's, untouched. No spacing, radius, type size, font weight, shadow or motion
   moved. The inverted "Primary Goal" slab stays inverted — `bg-zinc-900 text-white` in
   light, `dark:bg-foreground dark:text-background` in dark — because being the opposite
   of the page is the thing that panel is for.

   WHAT DID NOT CHANGE AND SHOULD HAVE: `min-h-screen` on the section below forces a full
   viewport inside whatever contains it, and `font-dmSans` names a family this app does
   not load (it falls back to `--font-body`, which is Geist). Both are the author's and
   both stay; the wrapper that mounts this decides its own height. */
import { cn } from '@/lib/utils'
import React, { useRef } from 'react'
import { ClippedAreaChart } from '@/components/ui/advanced-stats-utils/charts'
import { TimelineAnimation } from '@/components/ui/advanced-stats-utils/timeline-animation'

const kpis = [
  { label: 'Total Revenue', value: '$2.4M', change: '+12.5%', status: 'up' },
  {
    label: 'Active Subscriptions',
    value: '14,205',
    change: '+4.2%',
    status: 'up',
  },
  {
    label: 'Avg. Response Time',
    value: '184ms',
    change: '-8.1%',
    status: 'down',
  },
  { label: 'Churn Rate', value: '1.2%', change: '-0.4%', status: 'down' },
]

export default function AdvancedStats() {
  const timelineRef = useRef<HTMLDivElement>(null)

  return (
    <section
      ref={timelineRef}
      className="flex flex-col gap-8 py-4 bg-white dark:bg-background min-h-screen justify-center md:px-0 px-5 font-dmSans"
    >
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Chart Section */}
          <TimelineAnimation
            animationNum={1}
            timelineRef={timelineRef}
            className="lg:col-span-2 p-8 rounded-3xl bg-zinc-50 dark:bg-card border border-zinc-200 dark:border-border"
          >
            <ClippedAreaChart />
          </TimelineAnimation>

          {/* Breakdown Section */}
          <div>
            <div className="flex flex-col gap-4">
              <TimelineAnimation
                animationNum={2}
                timelineRef={timelineRef}
                className="p-6 rounded-3xl h-full bg-zinc-900 text-white dark:bg-foreground dark:text-background flex flex-col justify-between shadow-lg"
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 dark:text-background/60 mb-2">
                    Primary Goal
                  </p>
                  <h4 className="text-xl font-bold tracking-tight">
                    Enterprise Adoption
                  </h4>
                </div>
                <div className="mt-8">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-3xl font-semibold tracking-tighter ">
                      82%
                    </span>
                    <span className="text-xs font-medium text-zinc-400 dark:text-background/60 mb-1">
                      Target: 90%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-zinc-800 dark:bg-background/20 rounded-full overflow-hidden">
                    <div className="h-full bg-white dark:bg-background w-[82%] rounded-full" />
                  </div>
                </div>
              </TimelineAnimation>

              <TimelineAnimation
                animationNum={3}
                timelineRef={timelineRef}
                className="p-6 rounded-3xl h-full bg-zinc-50 dark:bg-card border border-zinc-200 dark:border-border"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="size-8 rounded-lg bg-zinc-50 dark:bg-muted flex items-center justify-center border border-zinc-100 dark:border-border">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      className="w-6 h-6 text-zinc-900 dark:text-foreground"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M15 8C15 9.65685 13.6569 11 12 11C10.3431 11 9 9.65685 9 8C9 6.34315 10.3431 5 12 5C13.6569 5 15 6.34315 15 8Z" />
                      <path d="M16 4C17.6569 4 19 5.34315 19 7C19 8.22309 18.2681 9.27523 17.2183 9.7423" />
                      <path d="M13.7143 14H10.2857C7.91876 14 5.99998 15.9188 5.99998 18.2857C5.99998 19.2325 6.76749 20 7.71426 20H16.2857C17.2325 20 18 19.2325 18 18.2857C18 15.9188 16.0812 14 13.7143 14Z" />
                      <path d="M17.7143 13C20.0812 13 22 14.9188 22 17.2857C22 18.2325 21.2325 19 20.2857 19" />
                      <path d="M8 4C6.34315 4 5 5.34315 5 7C5 8.22309 5.73193 9.27523 6.78168 9.7423" />
                      <path d="M3.71429 19C2.76751 19 2 18.2325 2 17.2857C2 14.9188 3.91878 13 6.28571 13" />
                    </svg>
                  </div>
                  <h4 className="font-bold text-zinc-900 dark:text-foreground">User Growth</h4>
                </div>
                <p className="text-sm text-zinc-500 dark:text-muted-foreground">
                  Organic acquisition is up{' '}
                  <span className="text-zinc-900 dark:text-foreground font-semibold">24%</span>{' '}
                  compared to previous quarter.
                </p>
              </TimelineAnimation>
            </div>
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6">
          {kpis.map((kpi, index) => (
            <TimelineAnimation
              animationNum={4 + index}
              timelineRef={timelineRef}
              key={kpi.label}
              className={cn(
                'p-6 rounded-2xl border bg-zinc-50 border-zinc-200 dark:bg-card dark:border-border transition-colors',
                kpi.status === 'up'
                  ? 'hover:border-emerald-400 hover:bg-emerald-50 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/10'
                  : 'hover:border-rose-400 hover:bg-rose-50 dark:hover:border-rose-500/60 dark:hover:bg-rose-500/10'
              )}
            >
              <p className="text-xs font-bold text-zinc-400 dark:text-muted-foreground uppercase tracking-widest mb-2">
                {kpi.label}
              </p>
              <div className="flex items-baseline justify-between">
                <p className="text-2xl font-black text-zinc-900 dark:text-foreground  tracking-tighter">
                  {kpi.value}
                </p>
                <span
                  className={cn(
                    'text-xs font-bold  px-1.5 py-0.5 rounded',
                    kpi.status === 'up'
                      ? 'text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-500/10'
                      : 'text-rose-600 bg-rose-50 dark:text-rose-400 dark:bg-rose-500/10'
                  )}
                >
                  {kpi.change}
                </span>
              </div>
            </TimelineAnimation>
          ))}
        </div>
      </div>
    </section>
  )
}
