import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockSupabase, callOpenAISummaryMock } = vi.hoisted(() => {
  return {
    mockSupabase: {
      auth: { getUser: vi.fn() },
      from: vi.fn(),
      rpc: vi.fn(),
    },
    callOpenAISummaryMock: vi.fn(),
  };
});

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock('@/services/aiSummaryService', async () => {
  const actual = await vi.importActual<
    typeof import('@/services/aiSummaryService')
  >('@/services/aiSummaryService');
  return {
    ...actual,
    callOpenAISummary: callOpenAISummaryMock,
  };
});

import { POST, GET } from './route';

const USER = { id: 'user-1' };

const RESERVATION_ID = '22222222-2222-4222-8222-222222222222';

const reflection = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: USER.id,
  framework_id: 'fw-1',
  content: { keep: 'うまくいった' },
  reflection_date: '2026-04-15',
  created_at: '',
  updated_at: '',
};

// まとめ分析は MIN_REFLECTIONS_FOR_SUMMARY (4) 件以上で実行される。
// レート制限・成功系のテストは下限を満たす必要があるので 4 件用意する。
const fourReflections = Array.from({ length: 4 }, (_, i) => ({
  ...reflection,
  id: `1111111${i}-1111-4111-8111-111111111111`,
  reflection_date: `2026-04-${String(13 + i).padStart(2, '0')}`,
}));

const completedSummary = {
  id: 'sum-1',
  user_id: USER.id,
  period: 'recent',
  period_start: '2026-04-13',
  period_end: '2026-04-19',
  reflection_count: 1,
  recurring_themes: ['t'],
  sustained_practices: [],
  emerging_challenges: [],
  growth_summary: 'g',
  mood_trend: 'stable',
  recommendations: { actions: [], focus_areas: [] },
  metadata: { tokens_used: 1, model: 'gpt-4o-mini', version: '1.0.0' },
  is_complete: true,
  expires_at: null,
  created_at: '2026-04-15T00:00:00Z',
  updated_at: '2026-04-15T00:00:00Z',
};

function setupReflectionsQuery(rows: unknown[], error: unknown = null) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    lte: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    // 新しい順で返る想定
    limit: vi.fn().mockResolvedValue({ data: [...rows].reverse(), error }),
  };
  return chain;
}

describe('POST /api/ai/summary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    callOpenAISummaryMock.mockReset();
  });

  it('未認証なら 401', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await POST();
    expect(res.status).toBe(401);
  });

  it('振り返りがなければ NO_REFLECTIONS', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    mockSupabase.from.mockImplementation(() => setupReflectionsQuery([]));
    const res = await POST();
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error.code).toBe('NO_REFLECTIONS');
  });

  it('振り返りが 4 件未満なら INSUFFICIENT_REFLECTIONS (422)', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    // 3 件 (=4 未満)
    mockSupabase.from.mockImplementation(() =>
      setupReflectionsQuery(fourReflections.slice(0, 3)),
    );
    const res = await POST();
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.error.code).toBe('INSUFFICIENT_REFLECTIONS');
    expect(json.error.required).toBe(4);
    expect(json.error.current).toBe(3);
    // 不足時は OpenAI を絶対に呼ばない
    expect(callOpenAISummaryMock).not.toHaveBeenCalled();
    // 予約 RPC も呼ばない (コスト 0)
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it('レート制限に達していたら 429', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    mockSupabase.from.mockImplementation(() => setupReflectionsQuery(fourReflections));
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [
        {
          reservation_id: null,
          used: 2,
          next_available_at: '2026-04-16T00:00:00Z',
          duplicate: false,
        },
      ],
      error: null,
    });

    const res = await POST();
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json.error.code).toBe('RATE_LIMITED');
    expect(json.rate_limit.remaining).toBe(0);
  });

  it('連続生成は 409 DUPLICATE_PERIOD', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    mockSupabase.from.mockImplementation(() => setupReflectionsQuery(fourReflections));
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [
        {
          reservation_id: null,
          used: null,
          next_available_at: null,
          duplicate: true,
        },
      ],
      error: null,
    });

    const res = await POST();
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error.code).toBe('DUPLICATE_PERIOD');
  });

  it('成功時に保存し 201 を返す', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });

    let fromCalls = 0;
    mockSupabase.from.mockImplementation((table: string) => {
      fromCalls += 1;
      if (table === 'retrospectives') return setupReflectionsQuery(fourReflections);
      if (table === 'frameworks') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }
      throw new Error(`unexpected table: ${table}`);
    });

    mockSupabase.rpc.mockImplementation((fn: string) => {
      if (fn === 'reserve_ai_summary_slot') {
        return Promise.resolve({
          data: [
            {
              reservation_id: RESERVATION_ID,
              used: 1,
              next_available_at: '2026-04-16T00:00:00Z',
              duplicate: false,
            },
          ],
          error: null,
        });
      }
      if (fn === 'complete_ai_summary') {
        return Promise.resolve({ data: completedSummary, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    callOpenAISummaryMock.mockResolvedValueOnce({
      payload: {
        recurring_themes: ['t'],
        sustained_practices: [],
        emerging_challenges: [],
        growth_summary: 'g',
        mood_trend: 'stable',
        recommendations: { actions: [], focus_areas: [] },
      },
      metadata: { tokens_used: 1, model: 'gpt-4o-mini', version: '1.0.0' },
    });

    const res = await POST();
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.summary.id).toBe('sum-1');
    expect(json.rate_limit.limit).toBe(2);
    expect(json.rate_limit.remaining).toBe(1);
    expect(fromCalls).toBeGreaterThanOrEqual(1);
  });

  it('DB の schema ({ fields }) を配列にしてプロンプトへ渡す', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    const fields = [{ id: 'keep', label: 'Keep' }];
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'retrospectives') return setupReflectionsQuery(fourReflections);
      return {
        select: vi.fn().mockReturnThis(),
        in: vi.fn().mockResolvedValue({
          data: [{ id: fourReflections[0].framework_id, schema: { fields } }],
          error: null,
        }),
      };
    });
    mockSupabase.rpc.mockResolvedValue({
      data: [{ reservation_id: RESERVATION_ID, used: 1, duplicate: false }],
      error: null,
    });
    callOpenAISummaryMock.mockRejectedValueOnce({ code: 'OPENAI_ERROR', message: 'stop' });

    await POST();

    const { frameworksById } = callOpenAISummaryMock.mock.calls[0][0];
    expect(frameworksById[fourReflections[0].framework_id].schema).toEqual(fields);
  });

  it('OpenAI 失敗時は予約を解放して 502', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    mockSupabase.from.mockImplementation(() => setupReflectionsQuery(fourReflections));

    const releaseSpy = vi.fn().mockResolvedValue({ data: true, error: null });
    mockSupabase.rpc.mockImplementation((fn: string) => {
      if (fn === 'reserve_ai_summary_slot') {
        return Promise.resolve({
          data: [
            {
              reservation_id: RESERVATION_ID,
              used: 1,
              next_available_at: null,
              duplicate: false,
            },
          ],
          error: null,
        });
      }
      if (fn === 'release_ai_summary_slot') return releaseSpy();
      return Promise.resolve({ data: null, error: null });
    });

    callOpenAISummaryMock.mockRejectedValueOnce({
      code: 'OPENAI_ERROR',
      message: 'boom',
    });

    const res = await POST();
    expect(res.status).toBe(502);
    expect(releaseSpy).toHaveBeenCalled();
  });

  function mockReservation(completeResult = { data: null, error: null as unknown }) {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    mockSupabase.from.mockImplementation((table: string) =>
      table === 'retrospectives'
        ? setupReflectionsQuery(fourReflections)
        : { select: vi.fn().mockReturnThis(), in: vi.fn().mockResolvedValue({ data: [] }) },
    );
    mockSupabase.rpc.mockImplementation((fn: string) =>
      Promise.resolve(
        fn === 'reserve_ai_summary_slot'
          ? { data: [{ reservation_id: RESERVATION_ID, used: 1 }], error: null }
          : fn === 'complete_ai_summary'
            ? completeResult
            : { data: true, error: null },
      ),
    );
  }

  const calledRpcs = () => mockSupabase.rpc.mock.calls.map(([fn]) => fn);

  it('応答があった失敗は回数に数え、billed は返さない', async () => {
    mockReservation();
    callOpenAISummaryMock.mockRejectedValueOnce({
      code: 'OPENAI_ERROR',
      message: 'bad json',
      billed: true,
    });

    const res = await POST();

    expect(res.status).toBe(502);
    expect((await res.json()).error).toEqual({ code: 'OPENAI_ERROR', message: 'bad json' });
    expect(calledRpcs()).toContain('fail_ai_summary_slot');
    expect(calledRpcs()).not.toContain('release_ai_summary_slot');
  });

  it('保存に失敗した場合も回数に数える', async () => {
    mockReservation({ data: null, error: { message: 'db down' } });
    callOpenAISummaryMock.mockResolvedValueOnce({ payload: {}, metadata: {} });

    const res = await POST();

    expect(res.status).toBe(500);
    expect(calledRpcs()).toContain('fail_ai_summary_slot');
    expect(calledRpcs()).not.toContain('release_ai_summary_slot');
  });
});

describe('GET /api/ai/summary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('未認証なら 401', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('最新の分析と振り返り件数を返す', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'ai_summaries') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          limit: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: completedSummary, error: null }),
        };
      }
      if (table === 'retrospectives') {
        // count + head のチェーン (select で count を要求し、最終的に Promise を返す)
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockResolvedValue({ count: 5, error: null }),
        };
      }
      throw new Error(`unexpected table: ${table}`);
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.summary.id).toBe('sum-1');
    expect(json.reflection_count).toBe(5);
    expect(json.min_required).toBe(4);
  });

  it('振り返り件数取得が失敗したら 500', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: USER }, error: null });
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'ai_summaries') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          limit: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        };
      }
      if (table === 'retrospectives') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockResolvedValue({ count: null, error: { message: 'boom' } }),
        };
      }
      throw new Error(`unexpected table: ${table}`);
    });

    const res = await GET();
    expect(res.status).toBe(500);
  });
});
