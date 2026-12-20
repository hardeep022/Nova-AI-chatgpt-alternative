import type {
  ChatMessagePayload,
  NormalizedStreamChunk,
  ProviderConnectionStatus,
} from '../types';
import { connectionError, errorMessage, responseError } from './providerUtils';

export interface OllamaPullProgress {
  status?: string;
  completed?: number;
  total?: number;
  percent?: number;
}

export class OllamaProvider {
  public static async testConnection(baseUrl: string): Promise<ProviderConnectionStatus> {
    try {
      const response = await fetch(`${baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) {
        return connectionError('ollama', `Ollama returned HTTP ${response.status}`);
      }

      const data = await response.json() as { models?: Array<{ name?: string }> };
      const installedModels = data.models
        ?.map(model => model.name)
        .filter((name): name is string => typeof name === 'string') ?? [];

      return {
        ok: true,
        provider: 'ollama',
        status: 'connected',
        message: installedModels.length > 0
          ? `Connected · ${installedModels.length} model${installedModels.length === 1 ? '' : 's'} installed`
          : 'Connected · No models installed',
        installedModels,
      };
    } catch (error) {
      return connectionError('ollama', `Cannot reach Ollama at ${baseUrl}: ${errorMessage(error)}`);
    }
  }

  public static async listModels(baseUrl: string): Promise<string[]> {
    const status = await this.testConnection(baseUrl);
    return status.installedModels ?? [];
  }

  public static async pullModel(
    model: string,
    baseUrl: string,
    onProgress: (progress: OllamaPullProgress) => void
  ): Promise<void> {
    const response = await fetch(`${baseUrl}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: model, stream: true }),
    });
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    if (!response.body) {
      throw new Error('Ollama returned an empty download response.');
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
        if (!line.trim()) continue;
        const data = JSON.parse(line) as OllamaPullProgress;
        onProgress({
          ...data,
          percent: data.total && data.completed
            ? Math.round((data.completed / data.total) * 100)
            : undefined,
        });
      }
    }
  }

  public static async streamChat(
    messages: ChatMessagePayload[],
    model: string,
    baseUrl: string,
    systemPrompt: string | undefined,
    onChunk: (chunk: NormalizedStreamChunk) => void,
    signal?: AbortSignal
  ): Promise<string> {
    const formattedMessages = systemPrompt
      ? [{ role: 'system', content: systemPrompt }, ...messages]
      : messages;
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: formattedMessages, stream: true }),
      signal,
    });
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    if (!response.body) {
      throw new Error('Ollama returned an empty chat response.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const data = JSON.parse(line) as {
          message?: { content?: string };
          done?: boolean;
        };
        const text = data.message?.content ?? '';
        if (text) {
          fullText += text;
          onChunk({ text, model, provider: 'ollama', done: data.done });
        }
      }
    }

    return fullText;
  }
}
