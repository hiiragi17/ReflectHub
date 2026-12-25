'use client';

import React from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Repeat,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { format, parseISO } from 'date-fns';
import { ja } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { useAISummary } from '@/hooks/useAISummary';
import { InsightCard } from './InsightCard';
import { RecommendationList } from './RecommendationList';
import { MoodTrendBadge } from './MoodTrendBadge';

function formatCreatedAt(value: string): string {
  try {
    const date = parseISO(value);
    if (!Number.isNaN(date.getTime())) {
      return format(date, 'yyyy/MM/dd HH:mm', { locale: ja });
    }
  } catch {
    // ignore
  }
  return value;
}

export function SummaryPanel() {
  const {
    summary,
    isLoading,
    isAnalyzing,
    error,
    rateLimit,
    reflectionCount,
    minRequired,
    analyze,
  } = useAISummary();

  const buttonLabel = summary ? '再分析する' : 'AI に分析させる';

  // 件数取得済みで minRequired を満たさないときはボタンを無効化する。
  // 取得前 (null) は既存の挙動を維持。
  const insufficient =
    reflectionCount !== null &&
    minRequired !== null &&
    reflectionCount < minRequired;
  const shortfall = insufficient
    ? Math.max(0, (minRequired ?? 0) - (reflectionCount ?? 0))
    : 0;

  return (
    <Card data-testid="summary-panel">
      <CardContent className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-900">
              AI ふりかえり
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {rateLimit && (
              <span className="text-xs text-gray-500">
                残り {rateLimit.remaining} / {rateLimit.limit} 回
              </span>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => void analyze()}
              disabled={isAnalyzing || isLoading || insufficient}
              variant={summary ? 'outline' : 'default'}
              data-testid="analyze-button"
              title={
                insufficient
                  ? `分析には ${minRequired} 件以上の振り返りが必要です（現在 ${reflectionCount} 件）`
                  : undefined
              }
            >
              <RefreshCw
                className={`w-4 h-4 ${isAnalyzing ? 'animate-spin' : ''}`}
              />
              {isAnalyzing ? '分析中…' : buttonLabel}
            </Button>
          </div>
        </div>

        <p className="text-xs text-gray-500">
          ボタンを押すと、直近の振り返り（本文・タグ・気分など）を OpenAI に送って分析します。
          <Link href="/privacy" className="ml-1 underline hover:text-gray-700">
            プライバシーポリシー
          </Link>
        </p>

        {insufficient && !error && (
          <div
            data-testid="insufficient-notice"
            role="status"
            className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-medium">
                分析にはあと {shortfall} 件の振り返りが必要です（現在 {reflectionCount} / {minRequired} 件）。
              </p>
              <p className="text-xs mt-1">
                複数件を比べて気づきを出すため、ある程度件数が貯まってから実行できます。
              </p>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className={cn(
              'flex items-start gap-2 rounded-md border p-3 text-sm',
              error.code === 'INSUFFICIENT_REFLECTIONS' || error.code === 'NO_REFLECTIONS'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-red-200 bg-red-50 text-red-700',
            )}
          >
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-medium">{error.message}</p>
              {error.code === 'RATE_LIMITED' && (
                <p className="text-xs mt-1">
                  時間をおいて再度お試しください（1 日{rateLimit?.limit ?? 2} 回まで）。
                </p>
              )}
              {error.code === 'INSUFFICIENT_REFLECTIONS' && (
                <p className="text-xs mt-1">
                  複数件を比べて気づきを出すため、ある程度件数が必要です。
                </p>
              )}
            </div>
          </div>
        )}

        {isLoading && !summary ? (
          <p className="text-sm text-gray-500">分析結果を読み込み中…</p>
        ) : summary ? (
          <div className="space-y-5">
            <div className="text-xs text-gray-500">
              直近 {summary.reflection_count} 件の振り返り（{summary.period_start} 〜{' '}
              {summary.period_end}）
            </div>

            <MoodTrendBadge trend={summary.mood_trend} />

            {summary.growth_summary && (
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
                <h3 className="text-sm font-semibold text-indigo-900 mb-1">
                  全体のまとめ
                </h3>
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                  {summary.growth_summary}
                </p>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-3">
              <InsightCard
                title="繰り返し出てくるテーマ"
                items={summary.recurring_themes}
                icon={Repeat}
                iconColor="text-blue-500"
                testId="recurring-themes"
              />
              <InsightCard
                title="継続できている習慣"
                items={summary.sustained_practices}
                icon={CheckCircle2}
                iconColor="text-green-500"
                testId="sustained-practices"
              />
              <InsightCard
                title="新しく出てきた課題"
                items={summary.emerging_challenges}
                icon={AlertCircle}
                iconColor="text-amber-500"
                testId="emerging-challenges"
              />
            </div>

            <RecommendationList recommendations={summary.recommendations} />

            <p className="text-xs text-gray-500">
              生成日時: {formatCreatedAt(summary.created_at)}（モデル:{' '}
              {summary.metadata.model}）
            </p>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-gray-200 p-6 text-center">
            <p className="text-sm text-gray-600">AI の分析はまだありません。</p>
            <p className="text-xs text-gray-500 mt-1">
              直近の振り返りをまとめて読み、繰り返し出てくるテーマ・続いている習慣・
              新しく出てきた課題を抽出します。
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
