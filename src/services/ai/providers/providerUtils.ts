import type { ProviderConnectionStatus } from '../types';

export function connectionError(
  provider: ProviderConnectionStatus['provider'],
  message: string
): ProviderConnectionStatus {
  return {
    ok: false,
    provider,
    status: 'error',
    message,
  };
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function responseError(response: Response): Promise<string> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return `HTTP ${response.status}: ${response.statusText || 'Request failed'}`;
  }

  if (typeof body === 'object' && body !== null) {
    const record = body as Record<string, unknown>;
    const error = record.error;
    if (typeof error === 'string') return error;
    if (typeof error === 'object' && error !== null) {
      const message = (error as Record<string, unknown>).message;
      if (typeof message === 'string') return message;
    }
    if (typeof record.message === 'string') return record.message;
  }

  return `HTTP ${response.status}: ${response.statusText || 'Request failed'}`;
}

export async function readSse(
  response: Response,
  onData: (data: Record<string, unknown>) => void
): Promise<void> {
  if (!response.body) {
    throw new Error('The provider returned an empty response body.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      onData(JSON.parse(data) as Record<string, unknown>);
    }
  }

  const finalLine = buffer.trim();
  if (finalLine.startsWith('data:')) {
    const data = finalLine.slice(5).trim();
    if (data && data !== '[DONE]') {
      onData(JSON.parse(data) as Record<string, unknown>);
    }
  }
}
