import type {
  ChatMessagePayload,
  NormalizedStreamChunk,
  ProviderConnectionStatus,
} from '../types';
import { connectionError, errorMessage, readSse, responseError } from './providerUtils';

export class AnthropicProvider {
  public static async testConnection(apiKey: string): Promise<ProviderConnectionStatus> {
    try {
      const response = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
      });
      if (!response.ok) {
        return connectionError('anthropic', await responseError(response));
      }
      return {
        ok: true,
        provider: 'anthropic',
        status: 'connected',
        message: 'Anthropic connection successful',
      };
    } catch (error) {
      return connectionError('anthropic', errorMessage(error));
    }
  }

  public static async streamChat(
    messages: ChatMessagePayload[],
    model: string,
    apiKey: string,
    systemPrompt: string | undefined,
    onChunk: (chunk: NormalizedStreamChunk) => void,
    signal?: AbortSignal
  ): Promise<string> {
    const body: Record<string, unknown> = {
      model,
      messages,
      stream: true,
      max_tokens: 4096,
    };
    if (systemPrompt) body.system = systemPrompt;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) throw new Error(await responseError(response));

    let fullText = '';
    await readSse(response, data => {
      if (data.type !== 'content_block_delta') return;
      const delta = data.delta as { text?: string } | undefined;
      const text = delta?.text ?? '';
      if (text) {
        fullText += text;
        onChunk({ text, model, provider: 'anthropic' });
      }
    });
    return fullText;
  }
}
