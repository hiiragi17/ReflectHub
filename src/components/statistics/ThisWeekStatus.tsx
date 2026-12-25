'use client';

import Link from 'next/link';
import { CheckCircle2, Clock, Flame, PenSquare } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type {
  NextAction,
  ThisWeekStatus,
  WeeklyStreakStats,
} from '@/types/analytics';

export interface ThisWeekStatusProps {
  status: ThisWeekStatus;
  streak: WeeklyStreakStats;
  previousAction: NextAction | null;
  reflectionHref?: string;
}

export default function ThisWeekStatusCard({
  status,
  streak,
  previousAction,
  reflectionHref = '/reflection',
}: ThisWeekStatusProps) {
  const { recorded, thisWeekCount } = status;

  const StatusIcon = recorded ? CheckCircle2 : Clock;
  const statusLabel = recorded ? `記録済 (${thisWeekCount}件)` : '未記録';
  const statusColor = recorded ? 'text-emerald-500' : 'text-gray-400';
  const helperText = recorded
    ? '今週の振り返りはバッチリです。'
    : '今週はまだ振り返りが記録されていません。';

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">今週</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <StatusIcon className={`w-10 h-10 ${statusColor}`} aria-hidden="true" />
          <p className="text-2xl font-bold text-gray-900">{statusLabel}</p>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-gray-600">
          <Flame className="w-5 h-5 text-orange-500" aria-hidden="true" />
          連続 {streak.currentStreak} 週（ベスト {streak.bestStreak} 週）
        </p>
        </div>

        <p className="text-xs text-gray-500">{helperText}</p>

        {previousAction && (
          <div className="rounded-md bg-gray-50 border border-gray-200 p-4">
            <p className="text-xs text-gray-500 mb-1">
              前回の「{previousAction.label}」（{previousAction.reflectionDate}・
              {previousAction.frameworkName}）
            </p>
            <p className="text-sm text-gray-900 whitespace-pre-wrap break-words">
              {previousAction.text}
            </p>
          </div>
        )}

        {!recorded && (
          <Link
            href={reflectionHref}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 text-sm font-medium transition-colors"
          >
            <PenSquare className="w-4 h-4" aria-hidden="true" />
            振り返りを書く
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
