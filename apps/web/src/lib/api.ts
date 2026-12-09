import {
  PLAYER_ID_HEADER,
  type AnswerRequest,
  type AnswerResponse,
  type FeedbackRequest,
  type FinishResponse,
  type SuggestRequest,
  type ShowPromptResponse,
  type StartRunResponse,
  type TodayResponse,
} from '@anqa/shared';
import { getPlayerId } from './player';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      [PLAYER_ID_HEADER]: getPlayerId(),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, data.error ?? res.statusText);
  }
  // 204 No Content (feedback, suggest) has no body to parse.
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  today: () => call<TodayResponse>('GET', '/today'),
  start: (turnstileToken?: string) =>
    call<StartRunResponse>('POST', '/run/start', { mode: 'DAILY', turnstileToken }),
  show: (runId: string, n: number) =>
    call<ShowPromptResponse>('POST', `/run/${runId}/prompt/${n}/show`),
  answer: (runId: string, req: AnswerRequest) =>
    call<AnswerResponse>('POST', `/run/${runId}/answer`, req),
  finish: (runId: string) => call<FinishResponse>('POST', `/run/${runId}/finish`),
  feedback: (req: FeedbackRequest) => call<void>('POST', '/feedback', req),
  suggest: (req: SuggestRequest) => call<void>('POST', '/suggest', req),
};
