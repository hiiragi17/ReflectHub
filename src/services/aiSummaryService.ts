import { getOpenAIClient, OPENAI_MODEL, ANALYSIS_VERSION } from '@/lib/openai/client';
import {
  SUMMARY_SYSTEM_PROMPT,
  buildSummaryUserPrompt,
  parseSummaryPayload,
  type BuildSummaryPromptInput,
} from '@/lib/openai/summaryPrompt';
import type {
  OpenAISummaryPayload,
  SummaryError,
  SummaryMetadata,
} from '@/types/summary';

// まとめ分析は投入トークンが大きく頻度が低いため、24h ローリングで 2 回までを推奨。
export const DAILY_RATE_LIMIT = 2;

// 期間サマリーは複数件の比較・推移から気づきを抽出するため、
// 件数が少なすぎると「1 件の言い換え」になりトークンコストに見合わない。
// 4 件未満の場合は分析を実行せず、ユーザーへ案内を返す。
export const MIN_REFLECTIONS_FOR_SUMMARY = 4;

// 分析に使うのは新しい順にこの件数まで。週 1 回の記録でも約 2 か月分になる。
export const RECENT_REFLECTIONS_LIMIT = 8;

export async function callOpenAISummary(
  input: BuildSummaryPromptInput,
): Promise<{ payload: OpenAISummaryPayload; metadata: SummaryMetadata }> {
  const client = getOpenAIClient();
  const userPrompt = buildSummaryUserPrompt(input);

  let response;
  try {
    response = await client.chat.completions.create({
      model: OPENAI_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      max_tokens: 1400,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OpenAI 呼び出しに失敗しました';
    const wrapped: SummaryError = { code: 'OPENAI_ERROR', message };
    throw wrapped;
  }

  const content = response.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw {
      code: 'OPENAI_ERROR',
      message: 'AI から空のレスポンスが返却されました。',
      billed: true,
    } satisfies SummaryError;
  }

  let payload: OpenAISummaryPayload;
  try {
    payload = parseSummaryPayload(content);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI レスポンスの解析に失敗しました。';
    throw { code: 'OPENAI_ERROR', message, billed: true } satisfies SummaryError;
  }

  const metadata: SummaryMetadata = {
    tokens_used: response.usage?.total_tokens ?? 0,
    model: response.model ?? OPENAI_MODEL,
    version: ANALYSIS_VERSION,
  };

  return { payload, metadata };
}

export const aiSummaryService = {
  callOpenAISummary,
};
