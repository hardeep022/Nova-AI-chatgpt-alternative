import type {
  ChatMessagePayload,
  NormalizedStreamChunk,
  ProviderConnectionStatus,
} from '../types';
import { connectionError, errorMessage, readSse, responseError } from './providerUtils';

export class OpenAIProvider {
  public static async testConnection(apiKey: string): Promise<ProviderConnectionStatus> {
    try {
      const response = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!response.ok) {
        return connectionError('openai', await responseError(response));
      }
      return {
        ok: true,
        provider: 'openai',
        status: 'connected',
        message: 'OpenAI connection successful',
      };
    } catch (error) {
      return connectionError('openai', errorMessage(error));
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
    const formattedMessages = systemPrompt
      ? [{ role: 'system', content: systemPrompt }, ...messages]
      : messages;
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model, messages: formattedMessages, stream: true }),
      signal,
    });
    if (!response.ok) throw new Error(await responseError(response));

    let fullText = '';
    await readSse(response, data => {
      const choices = data.choices as Array<{ delta?: { content?: string } }> | undefined;
      const text = choices?.[0]?.delta?.content ?? '';
      if (text) {
        fullText += text;
        onChunk({ text, model, provider: 'openai' });
      }
    });
    return fullText;
  }
}
