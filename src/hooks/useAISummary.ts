'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api/apiClient';
import type { Summary, SummaryError, SummaryResponse } from '@/types/summary';

interface RateLimitState {
  remaining: number;
  limit: number;
  reset_at: string;
}

export interface UseAISummaryState {
  summary: Summary | null;
  isLoading: boolean;
  isAnalyzing: boolean;
  error: SummaryError | null;
  rateLimit: RateLimitState | null;
  /** 振り返り件数 (GET 時に取得)。未取得時は null。 */
  reflectionCount: number | null;
  /** 分析実行に必要な最小件数 (サーバー定数を反映)。 */
  minRequired: number | null;
  analyze: () => Promise<void>;
}

async function parseError(response: Response): Promise<SummaryError> {
  try {
    const json = (await response.json()) as { error?: SummaryError };
    if (json?.error) return json.error;
  } catch {
    // ignore
  }
  return {
    code: 'INTERNAL_ERROR',
    message: `リクエストに失敗しました (${response.status})`,
  };
}

export function useAISummary(): UseAISummaryState {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<SummaryError | null>(null);
  const [rateLimit, setRateLimit] = useState<RateLimitState | null>(null);
  const [reflectionCount, setReflectionCount] = useState<number | null>(null);
  const [minRequired, setMinRequired] = useState<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const fetchExisting = async () => {
      try {
        const response = await fetch('/api/ai/summary', { credentials: 'include' });
        if (!response.ok) {
          const err = await parseError(response);
          if (!cancelled) setError(err);
          return;
        }
        const json = (await response.json()) as {
          summary: Summary | null;
          reflection_count?: number;
          min_required?: number;
        };
        if (cancelled) return;
        setSummary(json.summary);
        if (typeof json.reflection_count === 'number') {
          setReflectionCount(json.reflection_count);
        }
        if (typeof json.min_required === 'number') {
          setMinRequired(json.min_required);
        }
      } catch (err) {
        if (cancelled) return;
        setError({
          code: 'INTERNAL_ERROR',
          message: err instanceof Error ? err.message : '分析結果の取得に失敗しました',
        });
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchExisting();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, []);

  const analyze = useCallback(async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setError(null);
    try {
      // 状態を変える API は、CSRF トークンを付ける apiFetch を通す
      const response = await apiFetch('/api/ai/summary', { method: 'POST' });

      if (!response.ok) {
        const rateLimitClone = response.status === 429 ? response.clone() : null;
        const err = await parseError(response);
        if (rateLimitClone) {
          try {
            const json = (await rateLimitClone.json()) as {
              rate_limit?: RateLimitState;
            };
            if (json?.rate_limit && mountedRef.current) {
              setRateLimit(json.rate_limit);
            }
          } catch {
            // ignore
          }
        }
        if (mountedRef.current) setError(err);
        return;
      }

      const json = (await response.json()) as SummaryResponse;
      if (!mountedRef.current) return;
      setSummary(json.summary);
      setRateLimit(json.rate_limit);
    } catch (err) {
      if (!mountedRef.current) return;
      setError({
        code: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : '分析の実行に失敗しました',
      });
    } finally {
      if (mountedRef.current) setIsAnalyzing(false);
    }
  }, [isAnalyzing]);

  return {
    summary,
    isLoading,
    isAnalyzing,
    error,
    rateLimit,
    reflectionCount,
    minRequired,
    analyze,
  };
}
