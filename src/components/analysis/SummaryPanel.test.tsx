import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { SummaryPanel } from './SummaryPanel';
import { _resetCSRFCacheForTest } from '@/lib/api/apiClient';

const completedSummary = {
  id: 'sum-1',
  user_id: 'u1',
  period: 'recent',
  period_start: '2026-04-13',
  period_end: '2026-04-19',
  reflection_count: 3,
  recurring_themes: ['時間管理'],
  sustained_practices: ['朝活'],
  emerging_challenges: [],
  growth_summary: '安定して継続できています。',
  mood_trend: 'stable',
  recommendations: { actions: ['ポモドーロ'], focus_areas: ['集中環境'] },
  metadata: { tokens_used: 1, model: 'gpt-4o-mini', version: '1.0.0' },
  created_at: '2026-04-19T12:00:00Z',
  updated_at: '2026-04-19T12:00:00Z',
};

describe('SummaryPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    _resetCSRFCacheForTest();
  });

  it('既存のサマリーがあれば表示する', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ summary: completedSummary }), { status: 200 }),
    );

    render(<SummaryPanel />);

    await waitFor(() => {
      expect(screen.getByText('時間管理')).toBeInTheDocument();
    });
    expect(screen.getByTestId('mood-trend')).toBeInTheDocument();
    expect(screen.getByText(/3 件の振り返り/)).toBeInTheDocument();
  });

  it('サマリーが無ければ空状態を表示する', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ summary: null }), { status: 200 }),
    );

    render(<SummaryPanel />);

    await waitFor(() => {
      expect(screen.getByText(/分析はまだありません/)).toBeInTheDocument();
    });
  });

  it('振り返り件数が不足していたらボタンを無効化し理由を表示', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          summary: null,
          reflection_count: 1,
          min_required: 4,
        }),
        { status: 200 },
      ),
    );

    render(<SummaryPanel />);

    await waitFor(() => {
      expect(screen.getByTestId('insufficient-notice')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/あと 3 件の振り返りが必要です/),
    ).toBeInTheDocument();
    expect(screen.getByTestId('analyze-button')).toBeDisabled();
  });

  it('振り返り件数が下限を満たしていればボタンが有効になる', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          summary: null,
          reflection_count: 4,
          min_required: 4,
        }),
        { status: 200 },
      ),
    );

    render(<SummaryPanel />);

    await waitFor(() => {
      expect(screen.getByText(/分析はまだありません/)).toBeInTheDocument();
    });
    expect(screen.queryByTestId('insufficient-notice')).not.toBeInTheDocument();
    expect(screen.getByTestId('analyze-button')).not.toBeDisabled();
  });

  it('分析ボタンを押すと、CSRF トークンを付けて POST する', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).includes('csrf')) {
        return new Response(JSON.stringify({ token: 'csrf-token' }), { status: 200 });
      }
      if (init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            summary: completedSummary,
            rate_limit: { remaining: 1, limit: 2, reset_at: '2026-04-20T00:00:00Z' },
          }),
          { status: 201 },
        );
      }
      return new Response(JSON.stringify({ summary: null }), { status: 200 });
    });

    render(<SummaryPanel />);

    await waitFor(() => {
      expect(screen.getByText(/分析はまだありません/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('analyze-button'));

    await waitFor(() => {
      expect(screen.getByText('時間管理')).toBeInTheDocument();
    });

    const post = fetchSpy.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(post?.[0]).toBe('/api/ai/summary');
    expect(JSON.stringify([...new Headers(post?.[1]?.headers)])).toContain('csrf-token');
  });
});
