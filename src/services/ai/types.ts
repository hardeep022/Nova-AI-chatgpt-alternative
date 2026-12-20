export type AIProvider = 'ollama' | 'openrouter' | 'gemini' | 'openai' | 'anthropic';

export type ModelType = 'local' | 'cloud';

export type ModelCategory = 'best_free' | 'private' | 'lightweight' | 'coding' | 'free_cloud' | 'paid';

export type ModelCapability = 'chat' | 'code' | 'reasoning' | 'vision' | 'multilingual';

export type ModelAvailability = 'ready' | 'free_tier' | 'not_installed' | 'missing_key' | 'offline' | 'paid' | 'error';

export interface ModelDefinition {
  id: string;
  displayName: string;
  provider: AIProvider;
  type: ModelType;
  category: ModelCategory;
  description: string;
  capabilities: ModelCapability[];
  contextWindow?: number;
  freeTier: boolean;
  paid: boolean;
  pricingNote?: string;
  requiresApiKey: boolean;
  requiresOllama: boolean;
  supportsStreaming: boolean;
  recommendedFor?: string;
  bestFor?: string;
  speedRating?: 'Very Fast' | 'Fast' | 'Medium' | 'Standard';
  speedStars?: number;
  qualityStars?: number;
  privacyLabel?: string;
  recommendationBadge?: string;
  useCases?: string[];
}

export interface ChatMessagePayload {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface NormalizedStreamChunk {
  text: string;
  model: string;
  provider: AIProvider;
  finishReason?: string;
  done?: boolean;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface ProviderConnectionStatus {
  ok: boolean;
  provider: AIProvider;
  status: 'connected' | 'not_configured' | 'offline' | 'invalid_key' | 'error';
  message: string;
  installedModels?: string[];
  latencyMs?: number;
}
