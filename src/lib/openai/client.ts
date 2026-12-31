import OpenAI from 'openai';

let cachedClient: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  if (cachedClient) return cachedClient;

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured');
  }

  // 予約のリース (5 分) より先に打ち切る。再試行を含めて約 2 分。
  cachedClient = new OpenAI({ apiKey, timeout: 60_000, maxRetries: 1 });
  return cachedClient;
}

export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
export const ANALYSIS_VERSION = '1.0.0';

// テスト用にキャッシュをクリア
export function _resetOpenAIClient(): void {
  cachedClient = null;
}
