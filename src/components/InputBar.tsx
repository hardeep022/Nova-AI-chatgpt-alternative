import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useVoice, VOICE_LANGUAGES } from '../hooks/useVoice';
import { useToast } from './Toast';
import { ModelRegistry } from '../services/ai/modelRegistry';
import { OllamaProvider } from '../services/ai/providers/ollamaProvider';
import type { ModelDefinition } from '../services/ai/types';
import type { SupportedLanguage } from '../i18n/translations';

interface Props {
  onSend: (content: string) => void;
  isStreaming: boolean;
  onStop: () => void;
  onOpenScreenGuide?: () => void;
  onOpenImageGen?: () => void;
  onOpenCanvas?: () => void;
  onOpenSecurityTools?: () => void;
}

type UserGoal = 'everyday' | 'coding' | 'reasoning' | 'fast' | 'private' | 'voice';

const GOAL_OPTIONS: Array<{ id: UserGoal; label: string; icon: string; desc: string }> = [
  { id: 'everyday', label: 'Everyday', icon: '💬', desc: 'General conversation & daily queries' },
  { id: 'coding', label: 'Coding', icon: '💻', desc: 'Programming, debugging & refactoring' },
  { id: 'reasoning', label: 'Reasoning', icon: '🧠', desc: 'Deep logic, analysis & explanations' },
  { id: 'fast', label: 'Fast Response', icon: '⚡', desc: 'Low-latency quick answers' },
  { id: 'private', label: 'Private', icon: '🔒', desc: '100% offline & air-gapped on your PC' },
  { id: 'voice', label: 'Voice Chat', icon: '🎙️', desc: 'Fast conversational speech interaction' },
];

export function InputBar({
  onSend,
  isStreaming,
  onStop,
  onOpenScreenGuide,
  onOpenImageGen,
  onOpenCanvas,
  onOpenSecurityTools,
}: Props) {
  const { state, dispatch } = useApp();
  const { activeConversationId, conversations, settings } = state;
  const activeConversation = conversations.find(c => c.id === activeConversationId);
  const toast = useToast();

  const [value, setValue] = useState('');
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [installedOllamaModels, setInstalledOllamaModels] = useState<string[]>([]);
  const [isOllamaOnline, setIsOllamaOnline] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<Array<{ name: string; size: string; content?: string }>>([]);
  const [installingModel, setInstallingModel] = useState<string | null>(null);
  const [installProgress, setInstallProgress] = useState<number | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<UserGoal | null>(null);
  const [isFastMode, setIsFastMode] = useState(false);
  const [dismissedSuggestion, setDismissedSuggestion] = useState(false);
  const [expandedModelDetails, setExpandedModelDetails] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleVoiceTranscript = useCallback((transcriptText: string) => {
    setValue(transcriptText);
    onSend(transcriptText);
  }, [onSend]);

  const {
    isListening,
    isWakeWordEnabled,
    lang,
    setLang,
    error,
    voiceState,
    startListening,
    stopListening,
    toggleWakeWord,
  } = useVoice(handleVoiceTranscript);

  // Poll / Query Ollama models and register them
  const refreshOllamaModels = useCallback(async () => {
    const baseUrl = settings.ollamaUrl || 'http://localhost:11434';
    const checkRes = await OllamaProvider.testConnection(baseUrl);
    setIsOllamaOnline(checkRes.ok);
    if (checkRes.ok && checkRes.installedModels) {
      setInstalledOllamaModels(checkRes.installedModels);
      ModelRegistry.setDiscoveredOllamaModels(checkRes.installedModels);
    } else {
      setInstalledOllamaModels([]);
    }
  }, [settings.ollamaUrl]);

  useEffect(() => {
    refreshOllamaModels();
    const interval = setInterval(refreshOllamaModels, 10000);
    return () => clearInterval(interval);
  }, [refreshOllamaModels]);

  // Close menus on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowModelMenu(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setShowLangMenu(false);
      }
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setShowToolsMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Auto-resize textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const handleSend = () => {
    let textToSend = value.trim();
    if (attachedFiles.length > 0) {
      const attachmentsSummary = attachedFiles.map(f => `[Attached File: ${f.name} (${f.size})]\n${f.content || ''}`).join('\n\n');
      textToSend = textToSend ? `${textToSend}\n\n${attachmentsSummary}` : attachmentsSummary;
    }
    if (!textToSend || isStreaming) return;
    onSend(textToSend);
    setValue('');
    setAttachedFiles([]);
    setDismissedSuggestion(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSelectModel = (model: ModelDefinition) => {
    const availability = ModelRegistry.getModelAvailability(model, settings, installedOllamaModels, isOllamaOnline);

    if (activeConversation) {
      dispatch({ type: 'SET_MODEL', conversationId: activeConversation.id, model: model.id });
    } else {
      dispatch({ type: 'UPDATE_SETTINGS', settings: { defaultModel: model.id } });
    }
    setShowModelMenu(false);

    if (availability.status === 'not_installed') {
      toast.info(`"${model.displayName}" is not installed yet. Click [Install] to download it to your system.`);
    } else if (availability.status === 'missing_key') {
      toast.warning(`${model.displayName}: API key required. Click [Configure] to add your key.`);
    } else if (availability.status === 'offline') {
      toast.warning(`${model.displayName}: Ollama server is offline at localhost:11434.`);
    } else {
      toast.success(`Selected model: ${model.displayName}`);
    }
  };

  const handleInstallOllamaModel = async (e: React.MouseEvent, modelId: string, displayName: string) => {
    e.stopPropagation();
    if (installingModel) {
      toast.warning(`Another model download (${installingModel}) is already in progress.`);
      return;
    }

    setInstallingModel(displayName);
    setInstallProgress(0);
    toast.info(`Starting download for ${displayName}… Please keep Nova open.`);

    try {
      if (window.nova?.pullOllamaModel) {
        let cleanup: (() => void) | undefined;
        if (window.nova.onPullProgress) {
          cleanup = window.nova.onPullProgress((data) => {
            if (typeof data.percent === 'number') {
              setInstallProgress(data.percent);
            }
          });
        }

        const res = await window.nova.pullOllamaModel(modelId, settings.ollamaUrl);
        cleanup?.();

        if (!res.ok) {
          throw new Error(res.error || 'Download failed');
        }
      } else {
        await OllamaProvider.pullModel(modelId, settings.ollamaUrl, (data) => {
          if (typeof data.percent === 'number') {
            setInstallProgress(data.percent);
          }
        });
      }

      await refreshOllamaModels();
      toast.success(`✓ ${displayName} successfully installed and ready!`);
      if (activeConversation) {
        dispatch({ type: 'SET_MODEL', conversationId: activeConversation.id, model: modelId });
      }
    } catch (err: any) {
      toast.error(`Install Failed for ${displayName}: ${err.message || err}`);
    } finally {
      setInstallingModel(null);
      setInstallProgress(null);
    }
  };

  const handleToggleFastMode = () => {
    const nextFast = !isFastMode;
    setIsFastMode(nextFast);
    if (nextFast) {
      const fastModelId = ModelRegistry.resolveFastModel(installedOllamaModels);
      const fastDef = ModelRegistry.getModel(fastModelId);
      if (fastDef) {
        handleSelectModel(fastDef);
        toast.info(`⚡ Fast Mode Enabled: Using ${fastDef.displayName}`);
      }
    } else {
      toast.info('⚡ Fast Mode Disabled');
    }
  };

  const allModels = ModelRegistry.getAllModels(settings.showPaidProviders);
  const activeModelId = activeConversation?.model || settings.defaultModel || 'llama3.2';
  const activeModel = ModelRegistry.getModel(activeModelId) || {
    id: activeModelId,
    displayName: activeModelId,
    provider: 'ollama' as const,
    type: 'local' as const,
    category: 'lightweight' as const,
    description: 'Local Model',
    capabilities: ['chat'],
    freeTier: true,
    paid: false,
    requiresApiKey: false,
    requiresOllama: true,
    supportsStreaming: true,
  };

  const currentLangObj = VOICE_LANGUAGES.find(l => l.code === lang) || VOICE_LANGUAGES[0];

  // Compute goal recommendation
  const goalRecommendation = useMemo(() => {
    if (!selectedGoal) return null;
    return ModelRegistry.recommendModelForGoal(selectedGoal, settings, installedOllamaModels, isOllamaOnline);
  }, [selectedGoal, settings, installedOllamaModels, isOllamaOnline]);

  // Compute context-aware prompt recommendation
  const promptSuggestion = useMemo(() => {
    if (dismissedSuggestion || !value.trim() || value.trim().length < 5) return null;
    const suggestion = ModelRegistry.recommendModelForPrompt(value, settings, installedOllamaModels, isOllamaOnline);
    if (suggestion && suggestion.recommendedModel.id !== activeModelId) {
      return suggestion;
    }
    return null;
  }, [value, dismissedSuggestion, activeModelId, settings, installedOllamaModels, isOllamaOnline]);

  return (
    <div className="nova-composer-wrapper">
      {/* Context-Aware Recommendation Floating Chip */}
      {promptSuggestion && (
        <div
          style={{
            margin: '0 auto 8px auto',
            maxWidth: '680px',
            background: 'rgba(99, 102, 241, 0.12)',
            border: '1px solid rgba(99, 102, 241, 0.3)',
            borderRadius: '12px',
            padding: '6px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '12px',
            backdropFilter: 'blur(8px)',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>💡</span>
            <span>
              Recommended: <strong>{promptSuggestion.recommendedModel.displayName}</strong>
              <span style={{ color: 'var(--text-muted)', marginLeft: '6px' }}>— {promptSuggestion.reason}</span>
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={() => handleSelectModel(promptSuggestion.recommendedModel)}
              style={{
                background: 'var(--accent)',
                color: '#fff',
                border: 'none',
                padding: '3px 10px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Use {promptSuggestion.recommendedModel.displayName}
            </button>
            <button
              onClick={() => setDismissedSuggestion(true)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: '14px',
                cursor: 'pointer',
                padding: '0 4px',
              }}
              title="Dismiss suggestion"
            >
              ×
            </button>
          </div>
        </div>
      )}

      <div className={`nova-composer-card ${isListening ? 'listening' : ''} ${isStreaming ? 'streaming' : ''}`}>
        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={(e) => {
            const files = e.target.files;
            if (!files || files.length === 0) return;
            const newFiles: Array<{ name: string; size: string; content?: string }> = [];
            Array.from(files).forEach(file => {
              const sizeStr = `${(file.size / 1024).toFixed(1)} KB`;
              if (file.type.startsWith('text/') || file.name.endsWith('.md') || file.name.endsWith('.ts') || file.name.endsWith('.js') || file.name.endsWith('.json') || file.name.endsWith('.py')) {
                const reader = new FileReader();
                reader.onload = () => {
                  setAttachedFiles(prev => [...prev, { name: file.name, size: sizeStr, content: String(reader.result) }]);
                };
                reader.readAsText(file);
              } else {
                newFiles.push({ name: file.name, size: sizeStr });
              }
            });
            if (newFiles.length > 0) setAttachedFiles(prev => [...prev, ...newFiles]);
            e.target.value = '';
          }}
          style={{ display: 'none' }}
        />

        {/* Attached Files Pills */}
        {attachedFiles.length > 0 && (
          <div className="composer-attachments-row">
            {attachedFiles.map((file, idx) => (
              <div key={idx} className="composer-attachment-pill">
                <span className="attachment-icon">📎</span>
                <span className="attachment-name">{file.name}</span>
                <span className="attachment-size">({file.size})</span>
                <button
                  className="attachment-remove"
                  onClick={() => setAttachedFiles(prev => prev.filter((_, i) => i !== idx))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Active Model Download Progress Banner */}
        {installingModel && (
          <div
            style={{
              padding: '6px 12px',
              background: 'rgba(99,102,241,0.15)',
              borderBottom: '1px solid rgba(99,102,241,0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: 'var(--text-primary)',
            }}
          >
            <span>📥 Downloading <strong>{installingModel}</strong> into local Ollama…</span>
            <span style={{ fontWeight: 700, color: 'var(--accent-light)' }}>
              {installProgress !== null ? `${installProgress}%` : 'Pulling…'}
            </span>
          </div>
        )}

        {/* Text Input Area */}
        <div className="composer-input-row">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? `🎙️ Listening in ${currentLangObj.label}… Speak now!`
                : 'Message Nova… (Enter to send, Shift+Enter for newline)'
            }
            rows={1}
            disabled={isStreaming}
            className="composer-textarea"
            autoFocus
          />
        </div>

        {/* Bottom Control Bar */}
        <div className="composer-bottom-bar">
          {/* Left Controls */}
          <div className="composer-controls-left">
            {/* Quick Tools Plus Menu */}
            <div className="composer-menu-anchor" ref={toolsMenuRef}>
              <button
                className="composer-pill-btn tool-trigger"
                onClick={() => setShowToolsMenu(p => !p)}
                title="Open Quick Tools Hub"
              >
                <span className="btn-icon">＋</span>
              </button>

              {showToolsMenu && (
                <div className="composer-dropdown-menu tools-menu">
                  <div className="dropdown-menu-header">WORKSPACE TOOLS</div>
                  {onOpenScreenGuide && (
                    <button
                      className="dropdown-menu-item"
                      onClick={() => { setShowToolsMenu(false); onOpenScreenGuide(); }}
                    >
                      <span>🖥️</span>
                      <div className="item-text">
                        <strong>Screen Guide</strong>
                        <small>Real-time visual guidance</small>
                      </div>
                    </button>
                  )}
                  {onOpenImageGen && (
                    <button
                      className="dropdown-menu-item"
                      onClick={() => { setShowToolsMenu(false); onOpenImageGen(); }}
                    >
                      <span>🖼️</span>
                      <div className="item-text">
                        <strong>Image Studio</strong>
                        <small>Generate AI images</small>
                      </div>
                    </button>
                  )}
                  {onOpenCanvas && (
                    <button
                      className="dropdown-menu-item"
                      onClick={() => { setShowToolsMenu(false); onOpenCanvas(); }}
                    >
                      <span>🎨</span>
                      <div className="item-text">
                        <strong>Interactive Canvas</strong>
                        <small>Code sandbox & markdown</small>
                      </div>
                    </button>
                  )}
                  {onOpenSecurityTools && (
                    <button
                      className="dropdown-menu-item"
                      onClick={() => { setShowToolsMenu(false); onOpenSecurityTools(); }}
                    >
                      <span>🛡️</span>
                      <div className="item-text">
                        <strong>Cybersecurity Tools</strong>
                        <small>URL scan & password entropy</small>
                      </div>
                    </button>
                  )}
                  <button
                    className="dropdown-menu-item"
                    onClick={() => { setShowToolsMenu(false); dispatch({ type: 'SET_PRODUCTIVITY_OPEN', open: true }); }}
                  >
                    <span>📝</span>
                    <div className="item-text">
                      <strong>Reminders & Notes</strong>
                      <small>Productivity workspace</small>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Attachment Button */}
            <button
              className="composer-pill-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Attach File or Code"
            >
              <span className="btn-icon">📎</span>
            </button>

            {/* Fast Mode Toggle Pill */}
            <button
              className={`composer-pill-btn ${isFastMode ? 'active' : ''}`}
              onClick={handleToggleFastMode}
              title={isFastMode ? 'Fast Mode Active (Click to disable)' : 'Enable Fast Mode (Low latency local responses)'}
              style={{
                background: isFastMode ? 'rgba(234, 179, 8, 0.18)' : undefined,
                color: isFastMode ? '#eab308' : undefined,
                borderColor: isFastMode ? 'rgba(234, 179, 8, 0.4)' : undefined,
              }}
            >
              <span>⚡</span>
              <span style={{ fontSize: '11px', fontWeight: 600 }}>Fast Mode</span>
            </button>

            {/* Language Selector */}
            <div className="composer-menu-anchor" ref={langMenuRef}>
              <button
                className="composer-pill-btn lang-pill"
                onClick={() => setShowLangMenu(p => !p)}
                title="Change Speech / Interface Language"
              >
                <span className="lang-flag">{currentLangObj.flag}</span>
                <span className="lang-code">{currentLangObj.code.toUpperCase()}</span>
                <span className="arrow-down">▾</span>
              </button>

              {showLangMenu && (
                <div className="composer-dropdown-menu">
                  <div className="dropdown-menu-header">INPUT LANGUAGE</div>
                  {VOICE_LANGUAGES.map(l => (
                    <button
                      key={l.code}
                      className={`dropdown-menu-item ${lang === l.code ? 'selected' : ''}`}
                      onClick={() => {
                        setLang(l.code as SupportedLanguage);
                        setShowLangMenu(false);
                      }}
                    >
                      <span>{l.flag}</span>
                      <div className="item-text">
                        <strong>{l.label}</strong>
                        <small>{l.code.toUpperCase()}</small>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Upgraded Intelligent Model Selector */}
            <div className="composer-menu-anchor" ref={menuRef}>
              <button
                className="composer-pill-btn model-pill"
                onClick={() => setShowModelMenu(p => !p)}
                title="Change AI Reasoning Model & View Recommendations"
              >
                <span className="model-icon">
                  {activeModel.provider === 'gemini' ? '🔵' : activeModel.provider === 'openrouter' ? '⭐' : activeModel.provider === 'openai' ? '🟢' : activeModel.provider === 'anthropic' ? '🟡' : '🦙'}
                </span>
                <span className="model-name-label">{activeModel.displayName}</span>
                {activeModel.recommendationBadge && (
                  <span style={{ fontSize: '8px', padding: '1px 4px', borderRadius: '3px', background: 'rgba(99,102,241,0.2)', color: 'var(--accent-light)', fontWeight: 700 }}>
                    {activeModel.recommendationBadge.split(' ')[1] || 'BEST'}
                  </span>
                )}
                <span className="arrow-down">▾</span>
              </button>

              {showModelMenu && (
                <div className="composer-dropdown-menu model-menu" style={{ maxHeight: '490px', overflowY: 'auto', width: '380px' }}>
                  <div className="dropdown-menu-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>AI MODEL SELECTOR & ADVISOR</span>
                    <span style={{ fontSize: '9px', color: isOllamaOnline ? 'var(--success)' : 'var(--warning)', textTransform: 'none' }}>
                      {isOllamaOnline ? '● Local Engine Active' : '○ Local Offline'}
                    </span>
                  </div>

                  {/* ── 1. "What do you want to do?" Goal Selector ── */}
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border-subtle)', background: 'rgba(255,255,255,0.02)' }}>
                    <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      What do you want to do?
                    </div>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {GOAL_OPTIONS.map(g => (
                        <button
                          key={g.id}
                          onClick={() => setSelectedGoal(selectedGoal === g.id ? null : g.id)}
                          style={{
                            padding: '3px 8px',
                            fontSize: '10px',
                            borderRadius: '12px',
                            border: '1px solid',
                            borderColor: selectedGoal === g.id ? 'var(--accent)' : 'var(--border-subtle)',
                            background: selectedGoal === g.id ? 'rgba(99,102,241,0.2)' : 'var(--bg-card)',
                            color: selectedGoal === g.id ? 'var(--accent-light)' : 'var(--text-secondary)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            fontWeight: selectedGoal === g.id ? 700 : 500,
                            transition: 'all 0.15s ease',
                          }}
                          title={g.desc}
                        >
                          <span>{g.icon}</span>
                          <span>{g.label}</span>
                        </button>
                      ))}
                    </div>

                    {/* Goal Recommendation Card */}
                    {goalRecommendation && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px 10px',
                          background: 'rgba(99,102,241,0.12)',
                          border: '1px solid rgba(99,102,241,0.3)',
                          borderRadius: '8px',
                          fontSize: '11px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                          <span style={{ fontWeight: 700, color: 'var(--accent-light)' }}>
                            ⭐ Recommended: {goalRecommendation.recommendedModel.displayName}
                          </span>
                          <button
                            onClick={() => handleSelectModel(goalRecommendation.recommendedModel)}
                            style={{
                              background: 'var(--accent)',
                              color: '#fff',
                              border: 'none',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Use Model
                          </button>
                        </div>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '10.5px', lineHeight: '1.4' }}>
                          {goalRecommendation.reason}
                        </p>
                        {goalRecommendation.fallbackNotice && (
                          <div style={{ fontSize: '10px', color: '#eab308', marginTop: '2px' }}>
                            ⚠️ {goalRecommendation.fallbackNotice}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Render Model Card Component */}
                  {allModels.map(m => {
                    const avail = ModelRegistry.getModelAvailability(m, settings, installedOllamaModels, isOllamaOnline);
                    const isSelected = activeModelId === m.id;
                    const isExpanded = expandedModelDetails === m.id;
                    const isDownloading = installingModel === m.displayName;
                    const statusColor = avail.status === 'ready' || avail.status === 'free_tier' ? '#22c55e' : avail.status === 'offline' ? '#f59e0b' : '#ef4444';

                    return (
                      <div
                        key={m.id}
                        style={{
                          padding: '8px 10px',
                          borderBottom: '1px solid var(--border-subtle)',
                          background: isSelected ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                          transition: 'background 0.15s ease',
                        }}
                      >
                        {/* Header Row */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                          <div
                            onClick={() => handleSelectModel(m)}
                            style={{ cursor: 'pointer', flex: 1 }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '13px' }}>
                                {m.provider === 'gemini' ? '🔵' : m.provider === 'openrouter' ? '⭐' : m.provider === 'openai' ? '🟢' : m.provider === 'anthropic' ? '🟡' : '🦙'}
                              </span>
                              <strong style={{ fontSize: '12px', color: isSelected ? 'var(--accent-light)' : 'var(--text-primary)' }}>
                                {m.displayName}
                              </strong>
                              {m.recommendationBadge && (
                                <span style={{ fontSize: '8px', padding: '1px 5px', borderRadius: '3px', background: 'rgba(99,102,241,0.2)', color: 'var(--accent-light)', fontWeight: 700 }}>
                                  {m.recommendationBadge}
                                </span>
                              )}
                            </div>

                            {/* Subtitle / Purpose */}
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                              {m.bestFor || m.description}
                            </div>
                          </div>

                          {/* Action Button (Install / Configure / Select) */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '9px', color: statusColor, fontWeight: 700 }}>
                              {avail.label}
                            </span>
                            {avail.status === 'not_installed' && isOllamaOnline && (
                              <button
                                onClick={(e) => handleInstallOllamaModel(e, m.id, m.displayName)}
                                disabled={!!installingModel}
                                style={{
                                  padding: '3px 8px',
                                  fontSize: '10px',
                                  background: isDownloading ? 'rgba(99,102,241,0.3)' : 'var(--accent)',
                                  color: '#fff',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: isDownloading ? 'not-allowed' : 'pointer',
                                  fontWeight: 700,
                                }}
                              >
                                {isDownloading ? `${installProgress || 0}%` : 'Install'}
                              </button>
                            )}
                            {avail.status === 'missing_key' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowModelMenu(false);
                                  dispatch({ type: 'SET_SETTINGS_OPEN', open: true });
                                }}
                                style={{
                                  padding: '3px 8px',
                                  fontSize: '10px',
                                  background: 'var(--accent)',
                                  color: '#fff',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontWeight: 700,
                                }}
                              >
                                Configure
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Meta Tags Row */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '5px', fontSize: '10px', color: 'var(--text-muted)' }}>
                          <div style={{ display: 'flex', gap: '10px' }}>
                            <span>⚡ Speed: <strong>{m.speedRating || 'Fast'}</strong></span>
                            <span>{m.privacyLabel ? `🔒 ${m.privacyLabel}` : '☁️ Cloud'}</span>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedModelDetails(isExpanded ? null : m.id);
                            }}
                            style={{ background: 'none', border: 'none', color: 'var(--accent-light)', cursor: 'pointer', fontSize: '10px', padding: 0 }}
                          >
                            {isExpanded ? 'Hide info ▲' : 'Details ▼'}
                          </button>
                        </div>

                        {/* Expandable Comparison & Use Cases */}
                        {isExpanded && (
                          <div
                            style={{
                              marginTop: '6px',
                              padding: '6px 8px',
                              background: 'rgba(0,0,0,0.2)',
                              borderRadius: '6px',
                              fontSize: '10.5px',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                              <span>Speed: {'★'.repeat(m.speedStars || 4)}{'☆'.repeat(5 - (m.speedStars || 4))}</span>
                              <span>Quality: {'★'.repeat(m.qualityStars || 4)}{'☆'.repeat(5 - (m.qualityStars || 4))}</span>
                            </div>
                            {m.useCases && m.useCases.length > 0 && (
                              <div>
                                <div style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '9.5px', textTransform: 'uppercase', marginBottom: '2px' }}>
                                  Best Use Cases:
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                  {m.useCases.map((uc, i) => (
                                    <span key={i} style={{ background: 'rgba(255,255,255,0.05)', padding: '1px 6px', borderRadius: '3px', fontSize: '9.5px' }}>
                                      ✓ {uc}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Controls */}
          <div className="composer-controls-right">
            {/* Microphone Button */}
            <button
              className={`composer-mic-btn ${isListening ? 'listening' : ''} ${voiceState === 'permission_required' ? 'warning' : ''}`}
              onClick={isListening ? stopListening : startListening}
              title={
                voiceState === 'permission_required'
                  ? 'Microphone permission required - Click to allow'
                  : voiceState === 'unavailable'
                  ? (error || 'Microphone unavailable')
                  : isListening
                  ? 'Listening... Click to stop'
                  : `Start voice input (${currentLangObj.label})`
              }
              disabled={isStreaming}
            >
              {isListening ? (
                <span className="mic-listening-waveform">
                  <span className="bar b1" />
                  <span className="bar b2" />
                  <span className="bar b3" />
                </span>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              )}
            </button>

            {/* Wake Word Button */}
            <button
              className={`composer-wake-btn ${isWakeWordEnabled ? 'active' : ''}`}
              onClick={toggleWakeWord}
              title={isWakeWordEnabled ? 'Disable wake word "Nova"' : 'Enable wake word "Nova"'}
              disabled={isStreaming}
            >
              <span>✦</span>
            </button>

            {/* Send / Stop Button */}
            {isStreaming ? (
              <button
                className="composer-send-btn stop"
                onClick={onStop}
                title="Stop generation (Esc)"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="4" y="4" width="16" height="16" rx="2" />
                </svg>
              </button>
            ) : (
              <button
                className="composer-send-btn"
                onClick={handleSend}
                disabled={!value.trim() && attachedFiles.length === 0}
                title="Send message (Enter)"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
