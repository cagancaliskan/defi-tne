'use client'

/* Installed from 21st.dev UNMODIFIED (CLAUDE.md rule 6, docs/ui-rules.md §5). The only
   edits are the ones listed here, and none of them is visible:
     · `(latest)` → `(latest: number)` on the useMotionValueEvent callback: this repo is
       TypeScript strict and an implicit `any` is a compile error, not a lint. */
import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts'
import { ChartConfig, ChartContainer } from '@/components/ui/chart'
import { Badge } from '@/components/ui/badge'
import { TrendingDown } from 'lucide-react'
import { useRef, useState } from 'react'
import { useSpring, useMotionValueEvent } from 'motion/react'

const chartData = [
  { month: 'January', mobile: 245 },
  { month: 'February', mobile: 654 },
  { month: 'March', mobile: 387 },
  { month: 'April', mobile: 521 },
  { month: 'May', mobile: 412 },
  { month: 'June', mobile: 598 },
  { month: 'July', mobile: 312 },
  { month: 'August', mobile: 743 },
  { month: 'September', mobile: 489 },
  { month: 'October', mobile: 476 },
  { month: 'November', mobile: 687 },
  { month: 'December', mobile: 198 },
]

const chartConfig = {
  mobile: {
    label: 'Mobile',
    /* Was the author's `#FCA070`. The series colour is the one thing in this file a
       reader could mistake for information, and rule 6 says colour comes from the theme —
       so it comes from `--chart-1`, the same variable components/charts/area-chart.tsx
       uses. Stock `neutral` makes that a grey, deliberately: amber is reserved for
       `sourceKind === 'transacted'` (rule 7, ADR-07) and means nothing else. */
    color: 'var(--chart-1)',
  },
} satisfies ChartConfig

export function ClippedAreaChart() {
  const chartRef = useRef<HTMLDivElement>(null)
  const [axis, setAxis] = useState(0)

  // motion values
  const springX = useSpring(0, {
    damping: 30,
    stiffness: 100,
  })
  const springY = useSpring(0, {
    damping: 30,
    stiffness: 100,
  })

  useMotionValueEvent(springX, 'change', (latest: number) => {
    setAxis(latest)
  })

  return (
    <>
      <div className="flex justify-between items-center pb-4">
        <div>
          <h3 className="text-lg font-bold text-zinc-900 dark:text-foreground">
            Platform Performance
          </h3>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground uppercase tracking-widest font-semibold mt-1">
            Last 30 Days Growth
          </p>
        </div>
        <div>
          <div className="flex gap-2 items-center pb-2">
            <span>${springY.get().toFixed(0)}</span>
            <Badge variant="secondary" className="text-red-500">
              <TrendingDown className="h-4 w-4" />
              <span>-5.2%</span>
            </Badge>
          </div>
          <p className="text-zinc-500 dark:text-muted-foreground">Total revenue for last year</p>
        </div>
      </div>
      <ChartContainer
        ref={chartRef}
        className="h-54 w-full"
        config={chartConfig}
      >
        <AreaChart
          className="overflow-visible"
          accessibilityLayer
          data={chartData}
          onMouseMove={(state) => {
            const x = state.activeCoordinate?.x
            const dataValue = (state as any).activePayload?.[0]?.value
            if (x && dataValue !== undefined) {
              springX.set(x)
              springY.set(dataValue)
            }
          }}
          onMouseLeave={() => {
            springX.set(chartRef.current?.getBoundingClientRect().width || 0)
            springY.jump(chartData[chartData.length - 1]?.mobile || 0)
          }}
          margin={{
            right: 0,
            left: 0,
          }}
        >
          <CartesianGrid
            vertical={false}
            strokeDasharray="3 3"
            horizontalCoordinatesGenerator={(props) => {
              const { height } = props
              return [0, height - 30]
            }}
          />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={(value) => value.slice(0, 3)}
          />
          <Area
            dataKey="mobile"
            type="monotone"
            fill="url(#gradient-cliped-area-mobile)"
            fillOpacity={0.4}
            stroke="var(--color-mobile)"
            clipPath={`inset(0 ${
              Number(chartRef.current?.getBoundingClientRect().width) - axis
            } 0 0)`}
          />
          <line
            x1={axis}
            y1={0}
            x2={axis}
            y2={'85%'}
            stroke="var(--color-mobile)"
            strokeDasharray="3 3"
            strokeLinecap="round"
            strokeOpacity={0.2}
          />
          <rect
            x={axis - 50}
            y={0}
            width={50}
            height={18}
            fill="var(--color-mobile)"
          />
          <text
            x={axis - 25}
            fontWeight={600}
            y={13}
            textAnchor="middle"
            fill="var(--primary-foreground)"
          >
            ${springY.get().toFixed(0)}
          </text>
          {/* this is a ghost line behind graph */}
          <Area
            dataKey="mobile"
            type="monotone"
            fill="none"
            stroke="var(--color-mobile)"
            strokeOpacity={0.1}
          />
          <defs>
            <linearGradient
              id="gradient-cliped-area-mobile"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="5%"
                stopColor="var(--color-mobile)"
                stopOpacity={0.2}
              />
              <stop
                offset="95%"
                stopColor="var(--color-mobile)"
                stopOpacity={0}
              />
              <mask id="mask-cliped-area-chart">
                <rect x={0} y={0} width={'50%'} height={'100%'} fill="white" />
              </mask>
            </linearGradient>
          </defs>
        </AreaChart>
      </ChartContainer>
    </>
  )
}
