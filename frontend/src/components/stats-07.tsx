'use client';

import { PolarAngleAxis, RadialBar, RadialBarChart } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { type ChartConfig, ChartContainer } from '@/components/ui/chart';

export interface StatRingItem {
  name: string;
  /** Percentage between 0 and 100 displayed inside the ring. */
  percent: number;
  /** Primary display figure (e.g. "₹2,426.13" or "12"). */
  value: string;
  /** Secondary caption below the primary figure. */
  detail: string;
  /** Optional CSS color token for the ring arc. */
  fill?: string;
}

const DEFAULT_FILLS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
];

const chartConfig = {
  percent: {
    label: 'Progress',
    color: 'var(--primary)',
  },
} satisfies ChartConfig;

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export default function Stats07({
  items,
  ariaLabel = 'Page statistics',
}: {
  items: StatRingItem[];
  ariaLabel?: string;
}) {
  return (
    <section className="mb-5 w-full" aria-label={ariaLabel}>
      <dl className="grid w-full grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        {items.map((item, index) => {
          const pct = clampPercent(item.percent);
          const fill = item.fill ?? DEFAULT_FILLS[index % DEFAULT_FILLS.length];
          return (
            <Card
              className="min-w-0 border border-border p-3 shadow-[var(--shadow-card)] ring-0 sm:p-4"
              key={item.name}
            >
              <CardContent className="flex min-w-0 flex-col items-center gap-2 p-0 text-center sm:flex-row sm:items-center sm:gap-3 sm:text-left">
                <div className="relative flex size-[56px] shrink-0 items-center justify-center sm:size-[72px]">
                  <div className="scale-[0.78] sm:scale-100">
                    <ChartContainer
                      className="h-[72px] w-[72px]"
                      config={chartConfig}
                    >
                      <RadialBarChart
                        barSize={6}
                        data={[{ ...item, percent: pct, fill }]}
                        endAngle={-270}
                        innerRadius={26}
                        outerRadius={36}
                        startAngle={90}
                      >
                        <PolarAngleAxis
                          angleAxisId={0}
                          axisLine={false}
                          domain={[0, 100]}
                          tick={false}
                          type="number"
                        />
                        <RadialBar
                          angleAxisId={0}
                          background
                          cornerRadius={10}
                          dataKey="percent"
                          fill={fill}
                        />
                      </RadialBarChart>
                    </ChartContainer>
                  </div>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="font-medium text-xs text-foreground tabular-nums sm:text-sm">
                      {pct}%
                    </span>
                  </div>
                </div>
                <div className="w-full min-w-0">
                  <dt className="truncate font-medium text-muted-foreground text-[11px] uppercase tracking-[0.06em] sm:text-xs">
                    {item.name}
                  </dt>
                  <dd className="mt-0.5 truncate font-semibold text-foreground text-base leading-tight tabular-nums sm:text-lg">
                    {item.value}
                  </dd>
                  <dd className="mt-0.5 truncate text-muted-foreground text-[11px] sm:text-xs">
                    {item.detail}
                  </dd>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </dl>
    </section>
  );
}
