'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useStatistics } from '@/hooks/useStatistics';
import Header from '@/components/layout/Header';
import DashboardLoading from '@/app/dashboard/loading';
import ThisWeekStatus from '@/components/statistics/ThisWeekStatus';
import RecordHistory from '@/components/statistics/RecordHistory';
import { SummaryPanel } from '@/components/analysis/SummaryPanel';

export default function AnalyticsPage() {
  const { user, signOut, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const { summary, trends, distribution, isLoading, error, refetch } =
    useStatistics(user?.id);

  useEffect(() => {
    if (!authLoading && !user) {
      const currentPath = `${window.location.pathname}${window.location.search}`;
      router.push(`/auth?next=${encodeURIComponent(currentPath)}`);
    }
  }, [user, authLoading, router]);

  const handleSignOut = async () => {
    await signOut();
    router.push('/auth');
  };

  if (authLoading || !user) {
    return <DashboardLoading />;
  }

  return (
    <div className="min-h-screen bg-[#fafafa]">
      <Header
        isAuthenticated={!!user}
        userName={user.name}
        onSignOut={handleSignOut}
        title="統計・トレンド分析"
      />

      <main className="max-w-3xl mx-auto px-4 py-8">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between">
            <p className="text-red-800">{error}</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
            >
              再読み込み
            </button>
          </div>
        )}

        {isLoading && !summary ? (
          <div className="space-y-6">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-64 bg-white rounded-lg border border-gray-200 animate-pulse"
              />
            ))}
          </div>
        ) : summary && trends && distribution ? (
          <div className="space-y-6">
            <ThisWeekStatus
              status={summary.thisWeekStatus}
              streak={summary.weeklyStreak}
              previousAction={summary.previousAction}
            />

            <SummaryPanel />

            <RecordHistory
              total={summary.basicStats.total}
              heatmap={summary.weeklyHeatmap}
              monthly={trends.monthly}
              frameworks={distribution.frameworks}
            />
          </div>
        ) : null}
      </main>
    </div>
  );
}
