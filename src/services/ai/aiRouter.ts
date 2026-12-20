import { ModelRegistry } from './modelRegistry';
import { OllamaProvider } from './providers/ollamaProvider';
import { OpenRouterProvider } from './providers/openRouterProvider';
import { GeminiProvider } from './providers/geminiProvider';
import { OpenAIProvider } from './providers/openAIProvider';
import { AnthropicProvider } from './providers/anthropicProvider';
import type { ChatMessagePayload, NormalizedStreamChunk, ProviderConnectionStatus, AIProvider } from './types';
import type { Settings } from '../../types';

export interface StreamChatOptions {
  messages: ChatMessagePayload[];
  modelId: string;
  settings: Settings;
  systemPrompt?: string;
  onChunk: (chunk: NormalizedStreamChunk) => void;
  signal?: AbortSignal;
}

export class AIRouter {
  /**
   * Test connection to any supported provider
   */
  public static async testProviderConnection(
    provider: AIProvider,
    key?: string,
    ollamaUrl = 'http://localhost:11434'
  ): Promise<ProviderConnectionStatus> {
    if (provider === 'ollama') {
      return OllamaProvider.testConnection(ollamaUrl);
    }
    if (provider === 'openrouter') {
      return OpenRouterProvider.testConnection(key || '');
    }
    if (provider === 'gemini') {
      return GeminiProvider.testConnection(key || '');
    }
    if (provider === 'openai') {
      return OpenAIProvider.testConnection(key || '');
    }
    if (provider === 'anthropic') {
      return AnthropicProvider.testConnection(key || '');
    }
    return {
      ok: false,
      provider,
      status: 'error',
      message: `Unknown AI provider: ${provider}`,
    };
  }

  /**
   * Main entry-point to stream chat responses across all providers & environments
   */
  public static async streamChat(options: StreamChatOptions): Promise<string> {
    const { messages, modelId, settings, systemPrompt, onChunk, signal } = options;

    const modelDef = ModelRegistry.getModel(modelId) || {
      id: modelId,
      displayName: modelId,
      provider: 'ollama' as AIProvider,
      type: 'local' as const,
      category: 'private' as const,
      description: 'Local Model',
      capabilities: ['chat'],
      freeTier: true,
      paid: false,
      requiresApiKey: false,
      requiresOllama: true,
      supportsStreaming: true,
    };

    const provider = modelDef.provider;

    // ── 1. OpenRouter Free (Best Free Everyday) ──
    if (provider === 'openrouter') {
      const apiKey = settings.openrouterKey?.trim();
      if (!apiKey) {
        throw new Error(
          'OpenRouter API key is missing. Add your free key in Settings (⚙️) → Models to chat with OpenRouter Free.'
        );
      }
      return OpenRouterProvider.streamChat(messages, modelDef.id, apiKey, systemPrompt, onChunk, signal);
    }

    // ── 2. Google Gemini Free Tier ──
    if (provider === 'gemini') {
      const apiKey = settings.geminiKey?.trim();
      if (!apiKey) {
        throw new Error(
          'Google Gemini API key is missing. Add your free-tier key in Settings (⚙️) → Models to chat with Gemini Free.'
        );
      }
      return GeminiProvider.streamChat(messages, modelDef.id, apiKey, systemPrompt, onChunk, signal);
    }

    // ── 3. Optional Paid OpenAI ──
    if (provider === 'openai') {
      const apiKey = settings.openaiKey?.trim();
      if (!apiKey) {
        throw new Error('OpenAI API key is missing. Add your key in Settings (⚙️) → Models to chat with GPT-4o.');
      }
      return OpenAIProvider.streamChat(messages, modelDef.id, apiKey, systemPrompt, onChunk, signal);
    }

    // ── 4. Optional Paid Anthropic ──
    if (provider === 'anthropic') {
      const apiKey = settings.anthropicKey?.trim();
      if (!apiKey) {
        throw new Error('Anthropic Claude API key is missing. Add your key in Settings (⚙️) → Models to chat with Claude.');
      }
      return AnthropicProvider.streamChat(messages, modelDef.id, apiKey, systemPrompt, onChunk, signal);
    }

    // ── 5. Local Ollama Provider ──
    const ollamaUrl = settings.ollamaUrl || 'http://localhost:11434';

    // If running inside Electron desktop app with native context bridge
    if (typeof window !== 'undefined' && window.nova?.sendMessage && window.nova?.onChunk && window.nova?.onDone && window.nova?.onError) {
      return new Promise<string>((resolve, reject) => {
        let fullText = '';
        let settled = false;

        const cleanup = () => {
          if (window.nova?.clearListeners) {
            window.nova.clearListeners();
          }
        };

        if (signal) {
          signal.addEventListener('abort', () => {
            if (!settled) {
              settled = true;
              cleanup();
              reject(new DOMException('Aborted', 'AbortError'));
            }
          });
        }

        window.nova.clearListeners();

        window.nova.onChunk((chunk: string) => {
          if (settled) return;
          fullText += chunk;
          onChunk({
            text: chunk,
            model: modelDef.id,
            provider: 'ollama',
          });
        });

        window.nova.onDone((finalText: string) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(finalText || fullText);
        });

        window.nova.onError((err: string) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(err));
        });

        window.nova.sendMessage({
          messages: messages.map(m => ({ role: m.role === 'system' ? 'user' : m.role, content: m.content })),
          model: modelDef.id,
          provider: 'ollama',
          ollamaUrl,
          systemPrompt,
        });
      });
    }

    // Direct Browser / HTTP streaming (dev mode at http://localhost:5173)
    return OllamaProvider.streamChat(messages, modelDef.id, ollamaUrl, systemPrompt, onChunk, signal);
  }
}
