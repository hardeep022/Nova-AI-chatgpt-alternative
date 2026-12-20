import type {
  ChatMessagePayload,
  NormalizedStreamChunk,
  ProviderConnectionStatus,
} from '../types';
import { connectionError, errorMessage, readSse, responseError } from './providerUtils';

export class GeminiProvider {
  public static async testConnection(apiKey: string): Promise<ProviderConnectionStatus> {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (!response.ok) {
        return connectionError('gemini', await responseError(response));
      }
      return {
        ok: true,
        provider: 'gemini',
        status: 'connected',
        message: 'Gemini connection successful',
      };
    } catch (error) {
      return connectionError('gemini', errorMessage(error));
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
    const contents = messages.map(message => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));
    const body: Record<string, unknown> = { contents };
    if (systemPrompt) {
      body.systemInstruction = { parts: [{ text: systemPrompt }] };
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      }
    );
    if (!response.ok) throw new Error(await responseError(response));

    let fullText = '';
    await readSse(response, data => {
      const candidates = data.candidates as Array<{
        content?: { parts?: Array<{ text?: string }> };
      }> | undefined;
      const text = candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      if (text) {
        fullText += text;
        onChunk({ text, model, provider: 'gemini' });
      }
    });
    return fullText;
  }
}
