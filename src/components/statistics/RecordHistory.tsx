'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ActivityHeatmap from '@/components/statistics/ActivityHeatmap';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type {
  FrameworkDistribution,
  HeatmapCell,
  TrendPoint,
} from '@/types/analytics';

export interface RecordHistoryProps {
  total: number;
  heatmap: HeatmapCell[];
  monthly: TrendPoint[];
  frameworks: FrameworkDistribution[];
}

export default function RecordHistory({
  total,
  heatmap,
  monthly,
  frameworks,
}: RecordHistoryProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-900">記録の推移</h2>
        <p className="text-sm text-gray-500">
          全 {total} 件
          {frameworks.length > 0 &&
            `（${frameworks.map((f) => `${f.displayName} ${f.count}`).join('・')}）`}
        </p>
      </div>

      <ActivityHeatmap heatmap={heatmap} />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">月ごとの件数</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                  tickFormatter={(period: string) => `${Number(period.slice(5))}月`}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                  width={32}
                />
                <Tooltip formatter={(value) => [`${value} 件`, '振り返り数']} />
                <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
