import type { ModelDefinition, AIProvider, ModelAvailability } from './types';
import type { Settings } from '../../types';

export const STATIC_MODELS: ModelDefinition[] = [
  // ── ⚡ 1. BEST FOR EVERYTHING (Everyday Local) ────────────────────────
  {
    id: 'llama3.2',
    displayName: 'Llama 3.2',
    provider: 'ollama',
    type: 'local',
    category: 'lightweight',
    description: 'Ollama · ⚡ Fast Everyday Local (General Chat & Reasoning)',
    capabilities: ['chat', 'reasoning', 'multilingual'],
    contextWindow: 128000,
    freeTier: true,
    paid: false,
    pricingNote: '100% Free · Local & Private',
    requiresApiKey: false,
    requiresOllama: true,
    supportsStreaming: true,
    recommendedFor: 'Best for general everyday conversations, explanations, and offline desktop tasks',
    bestFor: 'Everyday conversations & general offline tasks',
    speedRating: 'Very Fast',
    speedStars: 5,
    qualityStars: 5,
    privacyLabel: '100% Local · Air-Gapped',
    recommendationBadge: '⭐ BEST FOR EVERYTHING',
    useCases: ['General conversation', 'Logic & reasoning', 'Everyday assistant tasks', '100% Offline queries'],
  },

  // ── 💻 2. BEST FOR CODING (Coding Local) ──────────────────────────────
  {
    id: 'qwen2.5-coder:1.5b',
    displayName: 'Qwen 2.5 Coder 1.5B',
    provider: 'ollama',
    type: 'local',
    category: 'coding',
    description: 'Ollama · ⚡ Ultra-Fast Local Code Completion',
    capabilities: ['code', 'chat'],
    contextWindow: 32768,
    freeTier: true,
    paid: false,
    pricingNote: '100% Free · Local & Private',
    requiresApiKey: false,
    requiresOllama: true,
    supportsStreaming: true,
    recommendedFor: 'Instant local code completions, syntax checks, scripts & debugging',
    bestFor: 'Fast code completion, scripts & syntax checks',
    speedRating: 'Very Fast',
    speedStars: 5,
    qualityStars: 4,
    privacyLabel: '100% Local · Air-Gapped',
    recommendationBadge: '⚡ FAST CODING',
    useCases: ['Writing helper functions', 'Syntax checks', 'Regex & Bash scripts', 'Code explanation'],
  },
  {
    id: 'qwen2.5-coder',
    displayName: 'Qwen 2.5 Coder 7B',
    provider: 'ollama',
    type: 'local',
    category: 'coding',
    description: 'Ollama · 💻 Flagship Dedicated Coding AI',
    capabilities: ['code', 'chat', 'reasoning'],
    contextWindow: 128000,
    freeTier: true,
    paid: false,
    pricingNote: '100% Free · Local & Private',
    requiresApiKey: false,
    requiresOllama: true,
    supportsStreaming: true,
    recommendedFor: 'Full software development, refactoring, algorithms & complex debugging',
    bestFor: 'Full software engineering & deep coding',
    speedRating: 'Medium',
    speedStars: 3,
    qualityStars: 5,
    privacyLabel: '100% Local · Air-Gapped',
    recommendationBadge: '💻 BEST FOR CODING',
    useCases: ['Software engineering', 'Refactoring & bug hunting', 'Architecture design', 'Multi-file codebases'],
  },

  // ── ☁️ 3. BEST FREE CLOUD & VISION (Multilingual Cloud) ────────────────
  {
    id: 'gemini-2.0-flash',
    displayName: 'Gemini Free',
    provider: 'gemini',
    type: 'cloud',
    category: 'free_cloud',
    description: 'Google · ☁️ Verified Free Tier (Multilingual Hindi/Punjabi & Vision)',
    capabilities: ['chat', 'code', 'reasoning', 'multilingual', 'vision'],
    contextWindow: 1048576,
    freeTier: true,
    paid: false,
    pricingNote: 'Free Tier · Rate limited (15 RPM)',
    requiresApiKey: true,
    requiresOllama: false,
    supportsStreaming: true,
    recommendedFor: 'Native multilingual queries in Punjabi/Hindi, screen guide & fast cloud reasoning',
    bestFor: 'Multilingual queries, vision & massive context',
    speedRating: 'Very Fast',
    speedStars: 5,
    qualityStars: 5,
    privacyLabel: 'Cloud · Google API',
    recommendationBadge: '☁️ MULTILINGUAL & VISION',
    useCases: ['Hindi / Punjabi fluent reasoning', 'Screen guide & vision analysis', 'Long-document analysis', 'Fast cloud answers'],
  },
];

export class ModelRegistry {
  private static dynamicOllamaModels: ModelDefinition[] = [];

  /**
   * Register installed models discovered from Ollama tags endpoint
   */
  public static setDiscoveredOllamaModels(modelNames: string[]): void {
    this.dynamicOllamaModels = modelNames.map(name => {
      const lower = name.toLowerCase();
      const baseName = name.split(':')[0].toLowerCase();
      // Match exact ID first (e.g. qwen3:1.7b), then base name for non-tagged models
      const existing = STATIC_MODELS.find(
        m => m.id.toLowerCase() === lower || (m.id.toLowerCase() === baseName && !m.id.includes(':'))
      );
      if (existing) {
        return { ...existing, id: existing.id };
      }
      return {
        id: name,
        displayName: name,
        provider: 'ollama' as AIProvider,
        type: 'local' as const,
        category: lower.includes('code') ? 'coding' : 'lightweight',
        description: 'Ollama · Installed Local Model',
        capabilities: ['chat', 'code'],
        freeTier: true,
        paid: false,
        pricingNote: '100% Free · Local & Private',
        requiresApiKey: false,
        requiresOllama: true,
        supportsStreaming: true,
      };
    });
  }

  /**
   * Get all registered models, deduplicated and optionally filtering out paid providers
   */
  public static getAllModels(showPaid = false): ModelDefinition[] {
    const map = new Map<string, ModelDefinition>();

    // Helper to compute unique canonical key
    const getCanonicalKey = (m: ModelDefinition) => {
      if (m.provider !== 'ollama') return m.id.toLowerCase();
      // Keep explicit versioned tags distinct (e.g. qwen3:1.7b, qwen2.5-coder:1.5b)
      if (m.id.includes(':') && !m.id.endsWith(':latest')) {
        return m.id.toLowerCase();
      }
      return m.id.split(':')[0].toLowerCase();
    };

    // Add static models
    for (const m of STATIC_MODELS) {
      if (!showPaid && m.paid) continue;
      map.set(getCanonicalKey(m), m);
    }

    // Add dynamically discovered Ollama models (merging/updating static definitions)
    for (const m of this.dynamicOllamaModels) {
      const key = getCanonicalKey(m);
      const existing = map.get(key);
      if (existing) {
        map.set(key, { ...existing, ...m });
      } else {
        map.set(key, m);
      }
    }

    return Array.from(map.values());
  }

  /**
   * Find a model by ID
   */
  public static getModel(id: string): ModelDefinition | undefined {
    // Check static models or dynamic models
    const all = this.getAllModels(true);
    return all.find(m => m.id === id || m.id.toLowerCase() === id.toLowerCase());
  }

  /**
   * Resolve preferred fast/lightweight model for Fast Mode & NLP quick tasks
   */
  public static resolveFastModel(installedOllamaModels: string[]): string {
    const hasTag = (tag: string) => installedOllamaModels.some(m => m.toLowerCase().includes(tag.toLowerCase()));
    if (hasTag('llama3.2')) return 'llama3.2';
    if (hasTag('qwen2.5-coder:1.5b')) return 'qwen2.5-coder:1.5b';
    return 'llama3.2';
  }

  /**
   * Resolve smart default model:
   * 1. Llama 3.2 (if installed)
   * 2. Qwen 2.5 Coder 1.5B (if installed)
   * 3. First installed Ollama model
   * 4. Fallback to Llama 3.2
   */
  public static resolveSmartDefaultModel(_settings: Settings, installedOllamaModels: string[]): string {
    const hasModel = (pattern: string) =>
      installedOllamaModels.some(m => m.toLowerCase().includes(pattern.toLowerCase()));

    if (hasModel('llama3.2')) return 'llama3.2';
    if (hasModel('qwen2.5-coder:1.5b') || hasModel('qwen2.5-coder')) return 'qwen2.5-coder:1.5b';
    if (installedOllamaModels.length > 0) return installedOllamaModels[0];

    return 'llama3.2';
  }

  /**
   * Check live availability of a model given settings and installed Ollama model list
   */
  public static getModelAvailability(
    model: ModelDefinition,
    settings: Settings,
    installedOllamaModels: string[],
    isOllamaRunning: boolean
  ): { status: ModelAvailability; label: string; reason?: string } {
    if (model.provider === 'ollama') {
      if (!isOllamaRunning) {
        return {
          status: 'offline',
          label: 'Ollama Offline',
          reason: `Ollama is not responding at ${settings.ollamaUrl || 'http://localhost:11434'}. Ensure the Ollama service is running.`,
        };
      }

      const isInstalled = installedOllamaModels.some(name => {
        const lowerName = name.toLowerCase();
        const lowerId = model.id.toLowerCase();
        if (lowerName === lowerId) return true;
        if (lowerId.includes(':') && !lowerId.endsWith(':latest')) {
          return lowerName === lowerId || lowerName.startsWith(`${lowerId}-`);
        }
        return lowerName.split(':')[0] === lowerId.split(':')[0];
      });

      if (!isInstalled) {
        return {
          status: 'not_installed',
          label: 'Not Installed',
          reason: `Model "${model.displayName}" is not installed in Ollama. Run: "ollama pull ${model.id}" in your terminal.`,
        };
      }
      return { status: 'ready', label: 'Ready' };
    }

    if (model.provider === 'gemini') {
      if (!settings.geminiKey?.trim()) {
        return {
          status: 'missing_key',
          label: 'API Key Required',
          reason: 'Google Gemini API key is missing. Add your free-tier key in Settings (⚙️) → Models.',
        };
      }
      return { status: model.freeTier ? 'free_tier' : 'ready', label: model.freeTier ? 'Free Tier' : 'Ready' };
    }

    return { status: 'ready', label: 'Ready' };
  }

  /**
   * Recommend a model based on user intent / goal
   */
  public static recommendModelForGoal(
    goal: 'everyday' | 'coding' | 'reasoning' | 'fast' | 'private' | 'voice',
    settings: Settings,
    installedOllamaModels: string[],
    isOllamaRunning: boolean
  ): { recommendedModel: ModelDefinition; reason: string; fallbackNotice?: string } {
    const all = this.getAllModels(settings.showPaidProviders);
    const getMod = (id: string) => all.find(m => m.id === id || m.id.toLowerCase() === id.toLowerCase()) || all[0];

    if (goal === 'coding') {
      const coderSmall = getMod('qwen2.5-coder:1.5b');
      return { recommendedModel: coderSmall, reason: 'Ultra-fast local coding model for instant syntax, algorithms and debugging.' };
    }

    if (goal === 'reasoning') {
      const llama = getMod('llama3.2');
      return { recommendedModel: llama, reason: 'Best balance of fast general reasoning, multi-turn dialogue, and local privacy.' };
    }

    if (goal === 'fast') {
      const llama = getMod('llama3.2');
      return { recommendedModel: llama, reason: 'Ultra-fast lightweight local assistant optimized for low latency.' };
    }

    if (goal === 'private') {
      const llama = getMod('llama3.2');
      return { recommendedModel: llama, reason: '100% private, runs entirely offline on your computer without external network calls.' };
    }

    if (goal === 'voice') {
      const llama = getMod('llama3.2');
      return { recommendedModel: llama, reason: 'Instant low-latency generation for smooth conversational voice audio.' };
    }

    // Default 'everyday'
    const llama = getMod('llama3.2');
    return { recommendedModel: llama, reason: 'Best fast everyday local companion for conversation and desktop tasks.' };
  }

  /**
   * Suggest a model based on prompt content
   */
  public static recommendModelForPrompt(
    prompt: string,
    settings: Settings,
    installedOllamaModels: string[],
    isOllamaRunning: boolean
  ): { recommendedModel: ModelDefinition; reason: string } | null {
    if (!prompt || prompt.trim().length < 5) return null;
    const p = prompt.toLowerCase();

    // Coding intent
    if (/\b(function|const|let|def|class|import|return|console\.log|debug|syntax|regex|typescript|python|rust|golang|c\+\+|css|html|sql|async|await|error|stacktrace|component)\b/i.test(p)) {
      const res = this.recommendModelForGoal('coding', settings, installedOllamaModels, isOllamaRunning);
      return { recommendedModel: res.recommendedModel, reason: "You're asking for programming or code assistance." };
    }

    // Multilingual or vision intent
    if (/[\u0900-\u097F\u0A00-\u0A7F]/.test(p) || /\b(hindi|punjabi|urdu|translate to|screenshot|image)\b/i.test(p)) {
      const gemini = this.getModel('gemini-2.0-flash');
      const isGeminiAvail = gemini && (this.getModelAvailability(gemini, settings, installedOllamaModels, isOllamaRunning).status === 'free_tier');
      if (isGeminiAvail && gemini) {
        return { recommendedModel: gemini, reason: 'Gemini Free offers native multilingual understanding for Hindi/Punjabi and vision.' };
      }
    }

    return null;
  }
}
