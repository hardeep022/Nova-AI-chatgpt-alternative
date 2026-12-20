import { useEffect, useRef, useState, useMemo, lazy, Suspense } from 'react';
import { useApp } from '../context/AppContext';
import { useChat } from '../hooks/useChat';
import { useToast } from './Toast';
import { useTranslation } from '../i18n/I18nContext';
import { MessageBubble } from './MessageBubble';
import { InputBar } from './InputBar';
import { MODELS, ASSISTANT_MODES, type AssistantMode } from '../types';

const PrivacyCenterModal = lazy(() => import('./PrivacyCenterModal').then(m => ({ default: m.PrivacyCenterModal })));
const GlobalSearchModal = lazy(() => import('./GlobalSearchModal').then(m => ({ default: m.GlobalSearchModal })));

interface Props {
  onAgentPrompt?: (prompt: string) => void;
  onOpenImageGen?: () => void;
  onOpenCanvas?: () => void;
  onOpenMemory?: () => void;
}

export function ChatView({
  onAgentPrompt,
  onOpenImageGen,
  onOpenCanvas,
}: Props) {
  const { state, dispatch } = useApp();
  const { activeConversationId, conversations } = state;
  const { t } = useTranslation();
  const toast = useToast();

  const activeConversation = conversations.find(c => c.id === activeConversationId);

  const {
    isStreaming,
    streamingContent,
    sendMessage,
    regenerate,
    editAndResend,
    deleteMessage,
    stopStreaming,
  } = useChat(activeConversationId);

  // Modals state
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);

  // Title Editing & Dropdowns
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [headerTitle, setHeaderTitle] = useState('');
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const [showExportDropdown, setShowExportDropdown] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const currentMode: AssistantMode = activeConversation?.mode ?? 'general';
  const currentModeConfig = ASSISTANT_MODES.find(m => m.id === currentMode) ?? ASSISTANT_MODES[0];

  const messages = activeConversation?.messages ?? [];
  const modelId = activeConversation?.model || state.settings.defaultModel;
  const model = MODELS.find(m => m.id === modelId) ?? {
    id: modelId,
    name: modelId,
    provider: 'ollama' as const,
    description: 'Local Model',
  };

  // Close menus on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setShowModelDropdown(false);
      }
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setShowModeDropdown(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingContent]);

  const handleStartEditTitle = () => {
    if (activeConversation) {
      setHeaderTitle(activeConversation.title);
      setIsEditingTitle(true);
    }
  };

  const saveHeaderTitle = () => {
    if (activeConversation && headerTitle.trim()) {
      dispatch({ type: 'SET_TITLE', conversationId: activeConversation.id, title: headerTitle.trim() });
    }
    setIsEditingTitle(false);
  };

  const handleSelectModel = (selectedModelId: string) => {
    const selectedDef = ModelRegistry.getModel(selectedModelId);
    if (activeConversation) {
      dispatch({ type: 'SET_MODEL', conversationId: activeConversation.id, model: selectedModelId });
    } else {
      dispatch({ type: 'UPDATE_SETTINGS', settings: { defaultModel: selectedModelId } });
    }
    setShowModelDropdown(false);

    if (selectedDef) {
      if (selectedDef.provider === 'openrouter' && !state.settings.openrouterKey) {
        toast.warning('OpenRouter Free requires an API Key. Click [Configure] to enter your key in Settings.');
      } else if (selectedDef.provider === 'gemini' && !state.settings.geminiKey) {
        toast.warning('Google Gemini requires an API Key. Click [Configure] to enter your key in Settings.');
      } else {
        toast.success(`Selected model: ${selectedDef.displayName}`);
      }
    }
  };

  const handleSelectMode = (mode: AssistantMode) => {
    if (activeConversation) {
      dispatch({ type: 'SET_MODE', conversationId: activeConversation.id, mode });
    } else {
      const id = crypto.randomUUID();
      dispatch({ type: 'NEW_CHAT', id, mode });
    }
    setShowModeDropdown(false);
  };

  const handleSendMessage = (content: string) => {
    if (onAgentPrompt && (currentMode === 'coding' || content.length > 15)) {
      onAgentPrompt(content);
    }

    if (!activeConversation) {
      const newId = crypto.randomUUID();
      dispatch({ type: 'NEW_CHAT', id: newId, mode: currentMode });
      sendMessage(content, newId);
    } else {
      sendMessage(content, activeConversation.id);
    }
  };

  const exportAsMarkdown = () => {
    if (!activeConversation) return;
    let md = `# ${activeConversation.title}\n\n`;
    md += `*Exported from Nova on ${new Date().toLocaleString()}*\n\n---\n\n`;
    for (const m of activeConversation.messages) {
      const roleName = m.role === 'user' ? 'User' : 'Assistant';
      md += `### ${roleName}\n${m.content}\n\n`;
    }
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported conversation as Markdown (.md)');
    setShowExportDropdown(false);
  };

  const exportAsText = () => {
    if (!activeConversation) return;
    let txt = `CONVERSATION: ${activeConversation.title}\n`;
    txt += `Date: ${new Date().toLocaleString()}\n`;
    txt += `Mode: ${activeConversation.mode || 'general'}\n`;
    txt += `Model: ${activeConversation.model || state.settings.defaultModel}\n`;
    txt += `--------------------------------------------------\n\n`;
    for (const m of activeConversation.messages) {
      const roleName = m.role === 'user' ? 'USER' : 'ASSISTANT';
      const time = new Date(m.timestamp).toLocaleTimeString();
      txt += `[${time}] ${roleName}:\n${m.content}\n\n`;
    }
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported conversation as Text (.txt)');
    setShowExportDropdown(false);
  };

  const hasMessages = messages.length > 0;

  return (
    <div className="nova-chat-view">
      {/* ── 1. Clean Top Bar ── */}
      <header className="nova-top-bar">
        {/* Left: Conversation Title & Mode */}
        <div className="topbar-left">
          {activeConversation ? (
            <div className="topbar-title-wrapper">
              {isEditingTitle ? (
                <input
                  type="text"
                  value={headerTitle}
                  onChange={e => setHeaderTitle(e.target.value)}
                  onBlur={saveHeaderTitle}
                  onKeyDown={e => e.key === 'Enter' && saveHeaderTitle()}
                  className="topbar-title-input"
                  autoFocus
                />
              ) : (
                <h2 className="topbar-title" onClick={handleStartEditTitle} title="Click to rename">
                  {activeConversation.title}
                  <span className="title-edit-hint">✏️</span>
                </h2>
              )}

              {/* Mode Selector Pill */}
              <div className="topbar-menu-anchor" ref={modeMenuRef}>
                <button
                  className="topbar-mode-pill"
                  onClick={() => setShowModeDropdown(p => !p)}
                  title="Change Assistant Mode"
                >
                  <span className="mode-icon">{currentModeConfig.icon}</span>
                  <span className="mode-name">{currentModeConfig.name}</span>
                  <span className="arrow-down">▾</span>
                </button>

                {showModeDropdown && (
                  <div className="topbar-dropdown-menu">
                    <div className="dropdown-menu-header">ASSISTANT MODE</div>
                    {ASSISTANT_MODES.map(m => (
                      <button
                        key={m.id}
                        className={`dropdown-menu-item ${currentMode === m.id ? 'selected' : ''}`}
                        onClick={() => handleSelectMode(m.id)}
                      >
                        <span>{m.icon}</span>
                        <div className="item-text">
                          <strong>{m.name} Mode</strong>
                          <small>{m.description}</small>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="topbar-brand-title">
              <span className="brand-dot" />
              <span>Nova Assistant</span>
            </div>
          )}
        </div>

        {/* Right: Model Selector, Privacy, Search, Export, Actions */}
        <div className="topbar-right">
          {/* Active Model Selector */}
          <div className="topbar-menu-anchor" ref={modelMenuRef}>
            <button
              className="topbar-pill-btn model"
              onClick={() => setShowModelDropdown(p => !p)}
              title="Select AI Model"
            >
              <span className="pill-dot" style={{ background: model.provider === 'ollama' ? '#22c55e' : '#8b5cf6' }} />
              <span className="pill-text">{model.name}</span>
              <span className="arrow-down">▾</span>
            </button>

            {showModelDropdown && (
              <div className="topbar-dropdown-menu" style={{ maxHeight: '420px', overflowY: 'auto', minWidth: '280px' }}>
                <div className="dropdown-menu-header">AI MODEL CATALOG</div>

                {/* ⭐ BEST FREE EVERYDAY */}
                <div className="dropdown-menu-section-label">⭐ BEST FREE EVERYDAY</div>
                {MODELS.filter(m => m.category === 'best_free').map(m => {
                  const isSelected = modelId === m.id;
                  const hasKey = !!state.settings.openrouterKey;
                  return (
                    <button
                      key={m.id}
                      className={`dropdown-menu-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectModel(m.id)}
                      title={m.description}
                    >
                      <span style={{ color: hasKey ? 'var(--success)' : 'var(--error)', fontSize: '10px' }}>●</span>
                      <div className="item-text" style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong>{m.name}</strong>
                          <span style={{ fontSize: '9px', color: hasKey ? 'var(--success)' : 'var(--error)', fontWeight: 600 }}>
                            {hasKey ? 'Free Tier' : 'Key Required'}
                          </span>
                        </div>
                        <small>{m.description}</small>
                      </div>
                    </button>
                  );
                })}

                {/* ⚡ FAST / LIGHTWEIGHT */}
                <div className="dropdown-menu-section-label">⚡ FAST / LIGHTWEIGHT</div>
                {MODELS.filter(m => m.category === 'lightweight').map(m => {
                  const isSelected = modelId === m.id;
                  return (
                    <button
                      key={m.id}
                      className={`dropdown-menu-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectModel(m.id)}
                      title={m.description}
                    >
                      <span>⚡</span>
                      <div className="item-text" style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong>{m.name}</strong>
                          <span style={{ fontSize: '9px', color: 'var(--success)', fontWeight: 600 }}>Fast Local</span>
                        </div>
                        <small>{m.description}</small>
                      </div>
                    </button>
                  );
                })}

                {/* 🔒 PRIVATE / OFFLINE */}
                <div className="dropdown-menu-section-label">🔒 PRIVATE / OFFLINE</div>
                {MODELS.filter(m => m.category === 'private').map(m => {
                  const isSelected = modelId === m.id;
                  return (
                    <button
                      key={m.id}
                      className={`dropdown-menu-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectModel(m.id)}
                      title={m.description}
                    >
                      <span>🔒</span>
                      <div className="item-text" style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong>{m.name}</strong>
                          <span style={{ fontSize: '9px', color: 'var(--success)', fontWeight: 600 }}>Local</span>
                        </div>
                        <small>{m.description}</small>
                      </div>
                    </button>
                  );
                })}

                {/* 💻 CODING */}
                <div className="dropdown-menu-section-label">💻 CODING (LOCAL)</div>
                {MODELS.filter(m => m.category === 'coding').map(m => {
                  const isSelected = modelId === m.id;
                  return (
                    <button
                      key={m.id}
                      className={`dropdown-menu-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectModel(m.id)}
                      title={m.description}
                    >
                      <span>🦙</span>
                      <div className="item-text" style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong>{m.name}</strong>
                          <span style={{ fontSize: '9px', color: 'var(--success)', fontWeight: 600 }}>Local</span>
                        </div>
                        <small>{m.description}</small>
                      </div>
                    </button>
                  );
                })}

                {/* ☁️ FREE CLOUD */}
                <div className="dropdown-menu-section-label">☁️ FREE CLOUD</div>
                {MODELS.filter(m => m.category === 'free_cloud').map(m => {
                  const isSelected = modelId === m.id;
                  const hasKey = !!state.settings.geminiKey;
                  return (
                    <button
                      key={m.id}
                      className={`dropdown-menu-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectModel(m.id)}
                      title={m.description}
                    >
                      <span>🔵</span>
                      <div className="item-text" style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong>{m.name}</strong>
                          <span style={{ fontSize: '9px', color: hasKey ? 'var(--success)' : 'var(--error)', fontWeight: 600 }}>
                            {hasKey ? 'Free Tier' : 'Key Required'}
                          </span>
                        </div>
                        <small>{m.description}</small>
                      </div>
                    </button>
                  );
                })}

                {/* 💳 OPTIONAL PAID MODELS */}
                {state.settings.showPaidProviders && (
                  <>
                    <div className="dropdown-menu-section-label">💳 OPTIONAL PAID MODELS</div>
                    {MODELS.filter(m => m.paid).map(m => {
                      const isSelected = modelId === m.id;
                      const hasKey = m.provider === 'openai' ? !!state.settings.openaiKey : m.provider === 'anthropic' ? !!state.settings.anthropicKey : !!state.settings.geminiKey;
                      return (
                        <button
                          key={m.id}
                          className={`dropdown-menu-item ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectModel(m.id)}
                          title={m.description}
                        >
                          <span style={{ fontSize: '10px' }}>💳</span>
                          <div className="item-text" style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <strong>{m.name}</strong>
                              <span style={{ fontSize: '9px', color: hasKey ? 'var(--accent-light)' : 'var(--error)', fontWeight: 600 }}>
                                {hasKey ? 'Paid API' : 'Key Required'}
                              </span>
                            </div>
                            <small>{m.description}</small>
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Privacy Status Pill */}
          <button
            className="topbar-pill-btn privacy"
            onClick={() => setIsPrivacyOpen(true)}
            title="Privacy Center (100% Encrypted & Local-First)"
          >
            <span className="pill-icon">🔒</span>
            <span className="pill-text">Private</span>
          </button>

          {/* Global Search Shortcut */}
          <button
            className="topbar-icon-btn"
            onClick={() => setIsGlobalSearchOpen(true)}
            title="Global Search (Ctrl+/)"
          >
            🔍
          </button>

          {/* Export Menu */}
          {activeConversation && hasMessages && (
            <div className="topbar-menu-anchor" ref={exportMenuRef}>
              <button
                className="topbar-icon-btn"
                onClick={() => setShowExportDropdown(p => !p)}
                title="Export Conversation"
              >
                📥
              </button>

              {showExportDropdown && (
                <div className="topbar-dropdown-menu export-menu">
                  <div className="dropdown-menu-header">EXPORT CHAT</div>
                  <button className="dropdown-menu-item" onClick={exportAsMarkdown}>
                    <span>📄</span>
                    <div className="item-text">
                      <strong>Markdown (.md)</strong>
                      <small>Formatted document</small>
                    </div>
                  </button>
                  <button className="dropdown-menu-item" onClick={exportAsText}>
                    <span>📝</span>
                    <div className="item-text">
                      <strong>Plain Text (.txt)</strong>
                      <small>Raw chat transcript</small>
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Clear / Delete Active Chat */}
          {activeConversation && (
            <button
              className="topbar-icon-btn danger"
              onClick={() => dispatch({ type: 'DELETE_CHAT', id: activeConversation.id })}
              title="Delete conversation"
            >
              🗑️
            </button>
          )}
        </div>
      </header>

      {/* ── 2. Center Workspace (Home Welcome vs Messages Area) ── */}
      <div className="nova-chat-body">
        {!activeConversation || !hasMessages ? (
          /* ── Clean Welcome State ── */
          <div className="nova-home-container">
            <div className="nova-home-hero">
              <div className="nova-hero-logo-glow">
                <div className="nova-hero-logo">✦</div>
              </div>
              <h1 className="nova-hero-title">Hello, I'm Nova</h1>
              <p className="nova-hero-subtitle">
                Your intelligent, private, multilingual desktop companion.
              </p>
            </div>
          </div>
        ) : (
          /* ── Spacious Active Messages Area ── */
          <div className="nova-messages-container" ref={messagesRef}>
            <div className="nova-messages-inner">
              {messages.map(msg => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onRegenerate={regenerate}
                  onEdit={editAndResend}
                  onDelete={deleteMessage}
                />
              ))}

              {/* Streaming AI Response */}
              {isStreaming && (
                <MessageBubble
                  message={{
                    id: '__streaming__',
                    role: 'assistant',
                    content: streamingContent,
                    timestamp: Date.now(),
                  }}
                  isStreaming
                  streamingContent={streamingContent}
                />
              )}

              <div ref={bottomRef} />
            </div>
          </div>
        )}
      </div>

      {/* ── 3. Unified Composer ── */}
      <footer className="nova-chat-footer">
        <InputBar
          onSend={handleSendMessage}
          isStreaming={isStreaming}
          onStop={stopStreaming}
          onOpenScreenGuide={() => dispatch({ type: 'SET_SCREEN_GUIDE_OPEN', open: true })}
          onOpenImageGen={onOpenImageGen}
          onOpenCanvas={onOpenCanvas}
          onOpenSecurityTools={() => dispatch({ type: 'SET_SECURITY_TOOLS_OPEN', open: true })}
        />
      </footer>

      {/* Modals */}
      <Suspense fallback={null}>
        <PrivacyCenterModal
          isOpen={isPrivacyOpen}
          onClose={() => setIsPrivacyOpen(false)}
        />
        <GlobalSearchModal
          isOpen={isGlobalSearchOpen}
          onClose={() => setIsGlobalSearchOpen(false)}
        />
      </Suspense>
    </div>
  );
}
