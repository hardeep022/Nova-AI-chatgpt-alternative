import type {
  ChatMessagePayload,
  NormalizedStreamChunk,
  ProviderConnectionStatus,
} from '../types';
import { connectionError, errorMessage, readSse, responseError } from './providerUtils';

export class OpenRouterProvider {
  public static async testConnection(apiKey: string): Promise<ProviderConnectionStatus> {
    try {
      const response = await fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://nova.desktop',
          'X-Title': 'Nova Desktop AI Assistant',
        },
      });
      if (!response.ok) {
        return connectionError('openrouter', await responseError(response));
      }
      return {
        ok: true,
        provider: 'openrouter',
        status: 'connected',
        message: 'OpenRouter connection successful',
      };
    } catch (error) {
      return connectionError('openrouter', errorMessage(error));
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
    const targetModel = model === 'openrouter/free' || model === 'openrouter:free'
      ? 'openrouter/auto'
      : model;
    const formattedMessages = systemPrompt
      ? [{ role: 'system', content: systemPrompt }, ...messages]
      : messages;
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://nova.desktop',
        'X-Title': 'Nova Desktop AI Assistant',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: targetModel, messages: formattedMessages, stream: true }),
      signal,
    });
    if (!response.ok) throw new Error(await responseError(response));

    let fullText = '';
    await readSse(response, data => {
      const choices = data.choices as Array<{ delta?: { content?: string } }> | undefined;
      const text = choices?.[0]?.delta?.content ?? '';
      if (text) {
        fullText += text;
        onChunk({ text, model, provider: 'openrouter' });
      }
    });
    return fullText;
  }
}
