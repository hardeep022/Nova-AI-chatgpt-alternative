import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useTranslation } from '../i18n/I18nContext';
import { ModelRegistry } from '../services/ai/modelRegistry';
import { AIRouter } from '../services/ai/aiRouter';
import { OllamaProvider } from '../services/ai/providers/ollamaProvider';
import type { Settings } from '../types';
import type { AIProvider, ProviderConnectionStatus } from '../services/ai/types';
import type { SupportedLanguage } from '../i18n/translations';

type Tab = 'general' | 'appearance' | 'models' | 'voice' | 'privacy' | 'profile';

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'general',    label: 'General',     icon: '⚙️' },
  { id: 'appearance', label: 'Appearance',  icon: '🎨' },
  { id: 'models',     label: 'AI Models',   icon: '🤖' },
  { id: 'voice',      label: 'Voice & TTS', icon: '🎙️' },
  { id: 'privacy',    label: 'Privacy',     icon: '🔒' },
  { id: 'profile',    label: 'Profile',     icon: '👤' },
];

export function SettingsModal() {
  const { state, dispatch } = useApp();
  const { language, setLanguage, t } = useTranslation();

  const [tab, setTab] = useState<Tab>('general');
  const [local, setLocal] = useState<Settings>({ ...state.settings });
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testResults, setTestResults] = useState<Record<string, ProviderConnectionStatus | undefined>>({});
  const [isTesting, setIsTesting] = useState<Record<string, boolean>>({});
  const [installingModel, setInstallingModel] = useState<string | null>(null);
  const [installProgress, setInstallProgress] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const update = () => setAvailableVoices(window.speechSynthesis.getVoices());
      update();
      window.speechSynthesis.onvoiceschanged = update;
    }
  }, []);

  useEffect(() => {
    setLocal({ ...state.settings });
  }, [state.isSettingsOpen, state.settings]);

  const refreshOllama = () => {
    OllamaProvider.listModels(local.ollamaUrl || 'http://localhost:11434')
      .then(models => {
        setOllamaModels(models);
        ModelRegistry.setDiscoveredOllamaModels(models);
      })
      .catch(() => setOllamaModels([]));
  };

  useEffect(() => {
    if (state.isSettingsOpen) {
      refreshOllama();
    }
  }, [state.isSettingsOpen, local.ollamaUrl]);

  if (!state.isSettingsOpen) return null;

  const handleClose = () => dispatch({ type: 'SET_SETTINGS_OPEN', open: false });

  const handleSave = () => {
    dispatch({ type: 'UPDATE_SETTINGS', settings: local });
    if (window.nova?.setSettings) window.nova.setSettings(local).catch(() => {});
    handleClose();
  };

  const handleInstallOllamaModel = async (modelId: string, displayName: string) => {
    if (installingModel) return;
    setInstallingModel(displayName);
    setInstallProgress(0);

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
        const res = await window.nova.pullOllamaModel(modelId, local.ollamaUrl);
        cleanup?.();
        if (!res.ok) throw new Error(res.error || 'Download failed');
      } else {
        await OllamaProvider.pullModel(modelId, local.ollamaUrl, (data) => {
          if (typeof data.percent === 'number') {
            setInstallProgress(data.percent);
          }
        });
      }
      refreshOllama();
    } catch (err: any) {
      console.error(err);
    } finally {
      setInstallingModel(null);
      setInstallProgress(null);
    }
  };

  const runTestConnection = async (provider: AIProvider) => {
    setIsTesting(p => ({ ...p, [provider]: true }));
    try {
      const keyMap: Record<string, keyof Settings> = {
        openrouter: 'openrouterKey',
        gemini: 'geminiKey',
        openai: 'openaiKey',
        anthropic: 'anthropicKey',
      };
      const key = provider === 'ollama' ? '' : (local[keyMap[provider]] as string);
      const res = await AIRouter.testProviderConnection(provider, key, local.ollamaUrl);
      setTestResults(p => ({ ...p, [provider]: res }));
      if (res.installedModels) {
        setOllamaModels(res.installedModels);
        ModelRegistry.setDiscoveredOllamaModels(res.installedModels);
      }
    } catch (err: any) {
      setTestResults(p => ({
        ...p,
        [provider]: {
          ok: false,
          provider,
          status: 'error',
          message: err.message || 'Connection test failed',
        },
      }));
    } finally {
      setIsTesting(p => ({ ...p, [provider]: false }));
    }
  };

  const allModels = ModelRegistry.getAllModels(local.showPaidProviders);

  return (
    <div className="nova-modal-overlay" onClick={handleClose}>
      <div className="nova-settings-modal" onClick={e => e.stopPropagation()}>
        {/* ── Settings Sidebar ── */}
        <aside className="settings-sidebar">
          <div className="settings-sidebar-header">
            <div className="settings-brand-icon">⚙️</div>
            <div className="settings-brand-meta">
              <span className="settings-title">Settings</span>
              <span className="settings-subtitle">Nova v1.0.0</span>
            </div>
          </div>

          <nav className="settings-nav">
            {TABS.map(tItem => (
              <button
                key={tItem.id}
                className={`settings-nav-btn ${tab === tItem.id ? 'active' : ''}`}
                onClick={() => setTab(tItem.id)}
              >
                <span className="nav-btn-icon">{tItem.icon}</span>
                <span className="nav-btn-label">{tItem.label}</span>
              </button>
            ))}
          </nav>

          <div className="settings-sidebar-footer">
            <div className="settings-creator-tag">
              Built by <strong>Hardeep Singh</strong>
            </div>
          </div>
        </aside>

        {/* ── Settings Main Content ── */}
        <div className="settings-content-area">
          <div className="settings-header-row">
            <h2 className="settings-section-heading">
              {TABS.find(tItem => tItem.id === tab)?.label}
            </h2>
            <button className="settings-close-x-btn" onClick={handleClose}>✕</button>
          </div>

          <div className="settings-scroll-body">
            {/* ── 1. General Tab ── */}
            {tab === 'general' && (
              <div className="settings-group">
                <div className="settings-field">
                  <label className="field-label">{t('language')}</label>
                  <p className="field-desc">Preferred display and speech conversation language</p>
                  <div className="segmented-control">
                    {[
                      { id: 'en' as SupportedLanguage, label: 'English (EN)' },
                      { id: 'hi' as SupportedLanguage, label: 'हिन्दी (Hindi)' },
                      { id: 'pa' as SupportedLanguage, label: 'ਪੰਜਾਬੀ (Punjabi)' },
                    ].map(l => (
                      <button
                        key={l.id}
                        className={`segment-btn ${language === l.id ? 'active' : ''}`}
                        onClick={() => setLanguage(l.id)}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="settings-field">
                  <label className="field-label">Global Persona & System Instructions</label>
                  <p className="field-desc">Custom behavior or context applied to all conversations</p>
                  <textarea
                    className="settings-textarea"
                    rows={4}
                    value={local.systemPrompt || ''}
                    onChange={e => setLocal(p => ({ ...p, systemPrompt: e.target.value }))}
                    placeholder="e.g. You are Nova, a friendly, helpful, and highly capable AI desktop assistant. You support English, Hindi, and Punjabi fluently."
                  />
                </div>

                <div className="settings-field">
                  <label className="field-label">About Nova</label>
                  <div className="settings-about-card">
                    <div className="about-brand">
                      <span className="about-logo">✦</span>
                      <div>
                        <strong>Nova Desktop AI Assistant</strong>
                        <p>Version 1.0.0 (Production Release)</p>
                      </div>
                    </div>
                    <div className="about-credit">
                      Created with ❤️ by <strong>Hardeep Singh</strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── 2. Appearance Tab ── */}
            {tab === 'appearance' && (
              <div className="settings-group">
                <div className="settings-field">
                  <label className="field-label">Theme Mode</label>
                  <p className="field-desc">Select Windows 11 dark or light theme</p>
                  <div className="segmented-control">
                    {(['dark', 'light', 'system'] as const).map(tTheme => (
                      <button
                        key={tTheme}
                        className={`segment-btn ${(local.theme ?? 'dark') === tTheme ? 'active' : ''}`}
                        onClick={() => setLocal(p => ({ ...p, theme: tTheme }))}
                      >
                        {tTheme === 'dark' ? '🌙 Dark Obsidian' : tTheme === 'light' ? '☀️ Frost Light' : '💻 System Match'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── 3. AI Models Tab (Multi-Provider Registry) ── */}
            {tab === 'models' && (
              <div className="settings-group">
                <div className="settings-field">
                  <label className="field-label">Default Reasoning Model</label>
                  <p className="field-desc">Used automatically when creating a new conversation</p>
                  <select
                    className="settings-select"
                    value={local.defaultModel}
                    onChange={e => setLocal(p => ({ ...p, defaultModel: e.target.value }))}
                  >
                    <optgroup label="⭐ Best Free Everyday">
                      {allModels.filter(m => m.category === 'best_free').map(m => (
                        <option key={m.id} value={m.id}>{m.displayName} ({m.description})</option>
                      ))}
                    </optgroup>
                    <optgroup label="🔒 Private / Offline (Local Ollama)">
                      {allModels.filter(m => m.category === 'private' || m.category === 'lightweight').map(m => (
                        <option key={m.id} value={m.id}>{m.displayName} ({m.description})</option>
                      ))}
                    </optgroup>
                    <optgroup label="💻 Coding (Local Ollama)">
                      {allModels.filter(m => m.category === 'coding').map(m => (
                        <option key={m.id} value={m.id}>{m.displayName} ({m.description})</option>
                      ))}
                    </optgroup>
                    <optgroup label="☁️ Free Cloud">
                      {allModels.filter(m => m.category === 'free_cloud').map(m => (
                        <option key={m.id} value={m.id}>{m.displayName} ({m.description})</option>
                      ))}
                    </optgroup>
                    {local.showPaidProviders && (
                      <optgroup label="💳 Optional Paid Models">
                        {allModels.filter(m => m.paid).map(m => (
                          <option key={m.id} value={m.id}>{m.displayName} ({m.description})</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {/* ── Free-First Provider Cards ── */}

                {/* 1. Ollama (Local) */}
                <div className="settings-about-card" style={{ gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>🦙</span>
                      <div>
                        <strong>Ollama (Local Offline AI)</strong>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {ollamaModels.length > 0
                            ? `🟢 Online · ${ollamaModels.length} models installed (${ollamaModels.slice(0, 3).join(', ')}${ollamaModels.length > 3 ? '...' : ''})`
                            : 'Endpoint: localhost:11434'}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        className="btn-secondary"
                        style={{ fontSize: '11px', padding: '4px 10px' }}
                        onClick={refreshOllama}
                        title="Refresh installed models"
                      >
                        Refresh
                      </button>
                      <button
                        className="btn-secondary"
                        style={{ fontSize: '11px', padding: '4px 10px' }}
                        onClick={() => runTestConnection('ollama')}
                        disabled={isTesting['ollama']}
                      >
                        {isTesting['ollama'] ? 'Testing…' : 'Test Connection'}
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    className="settings-input"
                    value={local.ollamaUrl || ''}
                    onChange={e => setLocal(p => ({ ...p, ollamaUrl: e.target.value }))}
                    placeholder="http://localhost:11434"
                  />
                  {testResults['ollama'] && (
                    <div style={{ fontSize: '11px', color: testResults['ollama'].ok ? 'var(--success)' : 'var(--warning)', marginTop: '2px' }}>
                      {testResults['ollama'].ok ? '🟢 ' : '⚠️ '}{testResults['ollama'].message}
                    </div>
                  )}

                  {/* Local Models Quick Management List */}
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '8px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Offline Model Availability
                    </div>
                    {[
                      { id: 'llama3.2', name: 'Llama 3.2', desc: 'Fast Everyday Local (2.0 GB)' },
                      { id: 'qwen2.5-coder:1.5b', name: 'Qwen 2.5 Coder 1.5B', desc: 'Ultra-Fast Local Coding (986 MB)' },
                      { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder 7B', desc: 'Flagship Dedicated Coding (4.7 GB)' },
                    ].map(localM => {
                      const isInstalled = ollamaModels.some(n => n === localM.id || n.startsWith(`${localM.id}:`));
                      const isDownloading = installingModel === localM.name;

                      return (
                        <div key={localM.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', padding: '4px 0' }}>
                          <div>
                            <strong>{localM.name}</strong>
                            <span style={{ color: 'var(--text-muted)', marginLeft: '6px', fontSize: '10px' }}>{localM.desc}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ color: isInstalled ? 'var(--success)' : 'var(--error)', fontWeight: 600, fontSize: '10px' }}>
                              {isInstalled ? '🟢 Ready' : '🔴 Not Installed'}
                            </span>
                            {!isInstalled && (
                              <button
                                className="btn-secondary"
                                style={{ fontSize: '10px', padding: '2px 8px', background: 'var(--accent)', color: '#fff', border: 'none' }}
                                onClick={() => handleInstallOllamaModel(localM.id, localM.name)}
                                disabled={!!installingModel}
                              >
                                {isDownloading ? `${installProgress || 0}%` : 'Install'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. OpenRouter Free */}
                <div className="settings-about-card" style={{ gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>⭐</span>
                      <div>
                        <strong>OpenRouter Free (Best Free Everyday)</strong>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cloud · Free tier / rate limited (API Key Required)</div>
                      </div>
                    </div>
                    <button
                      className="btn-secondary"
                      style={{ fontSize: '11px', padding: '4px 10px' }}
                      onClick={() => runTestConnection('openrouter')}
                      disabled={isTesting['openrouter']}
                    >
                      {isTesting['openrouter'] ? 'Testing…' : 'Test Connection'}
                    </button>
                  </div>
                  <input
                    type="password"
                    className="settings-input"
                    value={local.openrouterKey || ''}
                    onChange={e => setLocal(p => ({ ...p, openrouterKey: e.target.value }))}
                    placeholder="sk-or-v1-... (OpenRouter API Key)"
                  />
                  {testResults['openrouter'] && (
                    <div style={{ fontSize: '11px', color: testResults['openrouter'].ok ? 'var(--success)' : 'var(--error)', marginTop: '2px' }}>
                      {testResults['openrouter'].ok ? '🟢 ' : '🔴 '}{testResults['openrouter'].message}
                    </div>
                  )}
                </div>

                {/* 3. Google Gemini Free */}
                <div className="settings-about-card" style={{ gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>🔵</span>
                      <div>
                        <strong>Google Gemini Free</strong>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cloud · Verified Free Tier (Rate limited, API Key Required)</div>
                      </div>
                    </div>
                    <button
                      className="btn-secondary"
                      style={{ fontSize: '11px', padding: '4px 10px' }}
                      onClick={() => runTestConnection('gemini')}
                      disabled={isTesting['gemini']}
                    >
                      {isTesting['gemini'] ? 'Testing…' : 'Test Connection'}
                    </button>
                  </div>
                  <input
                    type="password"
                    className="settings-input"
                    value={local.geminiKey || ''}
                    onChange={e => setLocal(p => ({ ...p, geminiKey: e.target.value }))}
                    placeholder="AIzaSy... (Gemini API Key)"
                  />
                  {testResults['gemini'] && (
                    <div style={{ fontSize: '11px', color: testResults['gemini'].ok ? 'var(--success)' : 'var(--error)', marginTop: '2px' }}>
                      {testResults['gemini'].ok ? '🟢 ' : '🔴 '}{testResults['gemini'].message}
                    </div>
                  )}
                </div>

                {/* ── Show Paid Providers Toggle ── */}
                <div className="settings-field" style={{ marginTop: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                  <label className="switch-label">
                    <input
                      type="checkbox"
                      checked={!!local.showPaidProviders}
                      onChange={e => setLocal(p => ({ ...p, showPaidProviders: e.target.checked }))}
                    />
                    <span><strong>Show Paid Providers</strong> (OpenAI GPT-4o, Anthropic Claude, Gemini Pro)</span>
                  </label>
                  <p className="field-desc">Optional: Enable to configure commercial paid API keys. Hidden by default.</p>
                </div>

                {/* ── Optional Paid Providers ── */}
                {local.showPaidProviders && (
                  <>
                    {/* OpenAI */}
                    <div className="settings-about-card" style={{ gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '18px' }}>🟢</span>
                          <div>
                            <strong>OpenAI (💳 Paid Commercial API)</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>GPT-4o & GPT-4o Mini</div>
                          </div>
                        </div>
                        <button
                          className="btn-secondary"
                          style={{ fontSize: '11px', padding: '4px 10px' }}
                          onClick={() => runTestConnection('openai')}
                          disabled={isTesting['openai']}
                        >
                          {isTesting['openai'] ? 'Testing…' : 'Test Connection'}
                        </button>
                      </div>
                      <input
                        type="password"
                        className="settings-input"
                        value={local.openaiKey || ''}
                        onChange={e => setLocal(p => ({ ...p, openaiKey: e.target.value }))}
                        placeholder="sk-... (OpenAI API Key)"
                      />
                      {testResults['openai'] && (
                        <div style={{ fontSize: '11px', color: testResults['openai'].ok ? 'var(--success)' : 'var(--error)', marginTop: '2px' }}>
                          {testResults['openai'].ok ? '🟢 ' : '🔴 '}{testResults['openai'].message}
                        </div>
                      )}
                    </div>

                    {/* Anthropic */}
                    <div className="settings-about-card" style={{ gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '18px' }}>🟡</span>
                          <div>
                            <strong>Anthropic Claude (💳 Paid Commercial API)</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Claude 3.5 Sonnet & Haiku</div>
                          </div>
                        </div>
                        <button
                          className="btn-secondary"
                          style={{ fontSize: '11px', padding: '4px 10px' }}
                          onClick={() => runTestConnection('anthropic')}
                          disabled={isTesting['anthropic']}
                        >
                          {isTesting['anthropic'] ? 'Testing…' : 'Test Connection'}
                        </button>
                      </div>
                      <input
                        type="password"
                        className="settings-input"
                        value={local.anthropicKey || ''}
                        onChange={e => setLocal(p => ({ ...p, anthropicKey: e.target.value }))}
                        placeholder="sk-ant-... (Anthropic API Key)"
                      />
                      {testResults['anthropic'] && (
                        <div style={{ fontSize: '11px', color: testResults['anthropic'].ok ? 'var(--success)' : 'var(--error)', marginTop: '2px' }}>
                          {testResults['anthropic'].ok ? '🟢 ' : '🔴 '}{testResults['anthropic'].message}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── 4. Voice Tab ── */}
            {tab === 'voice' && (
              <div className="settings-group">
                <div className="settings-field">
                  <label className="field-label">Text-To-Speech (TTS) Voice</label>
                  <select
                    className="settings-select"
                    value={local.ttsVoice || ''}
                    onChange={e => setLocal(p => ({ ...p, ttsVoice: e.target.value }))}
                  >
                    <option value="">Default System Voice</option>
                    {availableVoices.map(v => (
                      <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                    ))}
                  </select>
                </div>

                <div className="settings-field">
                  <label className="field-label">Auto-Speak Responses</label>
                  <p className="field-desc">Automatically read aloud assistant answers</p>
                  <label className="switch-label">
                    <input
                      type="checkbox"
                      checked={!!local.autoSpeak}
                      onChange={e => setLocal(p => ({ ...p, autoSpeak: e.target.checked }))}
                    />
                    <span>Enable Text-To-Speech auto-playback</span>
                  </label>
                </div>

                <div className="settings-field">
                  <label className="field-label">Wake Word "Nova"</label>
                  <label className="switch-label">
                    <input
                      type="checkbox"
                      checked={!!local.wakeWordEnabled}
                      onChange={e => setLocal(p => ({ ...p, wakeWordEnabled: e.target.checked }))}
                    />
                    <span>Listen for wake word "Nova" in background</span>
                  </label>
                </div>
              </div>
            )}

            {/* ── 5. Privacy Tab ── */}
            {tab === 'privacy' && (
              <div className="settings-group">
                <div className="settings-field">
                  <div className="privacy-badge-banner">
                    <span className="privacy-banner-icon">🛡️</span>
                    <div>
                      <strong>100% Local-First & Encrypted</strong>
                      <p>All conversations and settings are stored locally on your device with hardware-level security.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── 6. Profile Tab ── */}
            {tab === 'profile' && (
              <div className="settings-group">
                <div className="settings-profile-card">
                  <div className="profile-large-avatar">👤</div>
                  <div className="profile-large-meta">
                    <h3>{state.currentUser?.displayName || 'Hardeep Singh'}</h3>
                    <p>Primary Workspace Owner • Pro License</p>
                    <span className="pro-badge">PRO ACTIVE</span>
                  </div>
                </div>

                <div className="settings-field" style={{ marginTop: '16px' }}>
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      handleClose();
                      dispatch({ type: 'SET_AUTH_OPEN', open: true });
                    }}
                  >
                    Manage Account & Security Keys
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Settings Footer Buttons */}
          <div className="settings-modal-footer">
            <button className="btn-secondary" onClick={handleClose}>Cancel</button>
            <button className="btn-primary" onClick={handleSave}>Save Changes</button>
          </div>
        </div>
      </div>
    </div>
  );
}
