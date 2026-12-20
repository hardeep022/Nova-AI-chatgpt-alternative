import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useTranslation } from '../i18n/I18nContext';
import type { Conversation } from '../types';

interface Props {
  onOpenTools?: () => void;
  onOpenMemory?: () => void;
  onOpenScreenGuide?: () => void;
  onOpenCanvas?: () => void;
  onOpenImageGen?: () => void;
}

export function Sidebar({
  onOpenTools,
  onOpenMemory,
  onOpenScreenGuide,
  onOpenCanvas,
  onOpenImageGen,
}: Props) {
  const { state, dispatch } = useApp();
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');

  const { conversations, activeConversationId, currentUser } = state;

  const handleNewChat = () => {
    dispatch({ type: 'NEW_CHAT' });
  };

  const handleSelect = (id: string) => {
    dispatch({ type: 'SELECT_CHAT', id });
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    dispatch({ type: 'DELETE_CHAT', id });
  };

  const handleTogglePin = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    dispatch({ type: 'TOGGLE_PIN', conversationId: id });
  };

  // Group conversations: Pinned, Today, Yesterday, Previous 7 Days, Older
  const groupedConversations = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const filtered = conversations.filter(c =>
      !query || c.title.toLowerCase().includes(query) || c.messages.some(m => m.content.toLowerCase().includes(query))
    );

    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;
    const todayStart = new Date().setHours(0, 0, 0, 0);
    const yesterdayStart = todayStart - oneDay;
    const sevenDaysStart = todayStart - (7 * oneDay);

    const pinned: Conversation[] = [];
    const today: Conversation[] = [];
    const yesterday: Conversation[] = [];
    const previous7Days: Conversation[] = [];
    const older: Conversation[] = [];

    for (const c of filtered) {
      if (c.pinned) {
        pinned.push(c);
      } else if (c.updatedAt >= todayStart) {
        today.push(c);
      } else if (c.updatedAt >= yesterdayStart) {
        yesterday.push(c);
      } else if (c.updatedAt >= sevenDaysStart) {
        previous7Days.push(c);
      } else {
        older.push(c);
      }
    }

    const groups: Array<{ label: string; items: Conversation[] }> = [];
    if (pinned.length > 0) groups.push({ label: '📌 Pinned', items: pinned });
    if (today.length > 0) groups.push({ label: '🕒 Today', items: today });
    if (yesterday.length > 0) groups.push({ label: '🕒 Yesterday', items: yesterday });
    if (previous7Days.length > 0) groups.push({ label: '🕒 Previous 7 Days', items: previous7Days });
    if (older.length > 0) groups.push({ label: '📁 Older', items: older });

    return groups;
  }, [conversations, searchQuery]);

  return (
    <aside className="nova-sidebar">
      {/* ── 1. Top Branding & New Chat ── */}
      <div className="sidebar-top">
        <div className="sidebar-brand-row">
          <div className="sidebar-brand">
            <div className="nova-logo-badge">✦</div>
            <span className="nova-brand-name">Nova</span>
          </div>
          <span className="sidebar-pro-pill">PRO</span>
        </div>

        <button className="sidebar-new-chat-btn" onClick={handleNewChat} id="new-chat-btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>{t('newChat')}</span>
          <kbd className="sidebar-kbd">Ctrl+N</kbd>
        </button>
      </div>

      {/* ── 2. Primary Navigation Tools ── */}
      <div className="sidebar-nav-section">
        <div className="sidebar-section-title">WORKSPACE</div>
        <div className="sidebar-nav-grid">
          <button
            className={`sidebar-nav-item ${!activeConversationId ? 'active' : ''}`}
            onClick={handleNewChat}
            title="Nova Home & Conversation"
          >
            <span className="nav-item-icon">💬</span>
            <span className="nav-item-label">Home & Chat</span>
          </button>

          {onOpenScreenGuide && (
            <button
              className="sidebar-nav-item"
              onClick={onOpenScreenGuide}
              title="Screen Guide & Real-Time AI Viewfinder"
            >
              <span className="nav-item-icon">🖥️</span>
              <span className="nav-item-label">Screen Guide</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 3. Search Bar ── */}
      <div className="sidebar-search-container">
        <div className="sidebar-search-box">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search conversations…"
            className="sidebar-search-input"
          />
          {searchQuery && (
            <button className="search-clear-btn" onClick={() => setSearchQuery('')}>
              ×
            </button>
          )}
        </div>
      </div>

      {/* ── 4. Conversation History Groups ── */}
      <div className="sidebar-history-list">
        {groupedConversations.length === 0 ? (
          <div className="sidebar-empty-history">
            {searchQuery ? 'No matching conversations' : 'No conversations yet'}
          </div>
        ) : (
          groupedConversations.map(group => (
            <div key={group.label} className="sidebar-history-group">
              <div className="sidebar-group-label">{group.label}</div>
              <div className="sidebar-group-items">
                {group.items.map(conv => {
                  const isActive = conv.id === activeConversationId;
                  const timeStr = new Date(conv.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                  return (
                    <div
                      key={conv.id}
                      className={`sidebar-conv-item ${isActive ? 'active' : ''}`}
                      onClick={() => handleSelect(conv.id)}
                    >
                      <div className="conv-item-main">
                        <span className="conv-item-title">{conv.title || 'New Conversation'}</span>
                        <span className="conv-item-time">{timeStr}</span>
                      </div>

                      {/* Item Actions (Pin, Delete) */}
                      <div className="conv-item-actions">
                        <button
                          className={`conv-action-btn pin ${conv.pinned ? 'pinned' : ''}`}
                          onClick={e => handleTogglePin(e, conv.id)}
                          title={conv.pinned ? 'Unpin' : 'Pin to top'}
                        >
                          📌
                        </button>
                        <button
                          className="conv-action-btn delete"
                          onClick={e => handleDelete(e, conv.id)}
                          title="Delete conversation"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── 5. Bottom Profile & Settings Card ── */}
      <div className="sidebar-footer">
        <div className="sidebar-profile-card" onClick={() => dispatch({ type: 'SET_AUTH_OPEN', open: true })}>
          <div className="profile-avatar">
            <span>👤</span>
            <span className="profile-status-dot" />
          </div>
          <div className="profile-meta">
            <span className="profile-name">{currentUser?.displayName || 'Hardeep Singh'}</span>
            <span className="profile-role">Pro Owner</span>
          </div>
          <button
            className="sidebar-settings-icon-btn"
            onClick={e => {
              e.stopPropagation();
              dispatch({ type: 'SET_SETTINGS_OPEN', open: true });
            }}
            title="Settings (Ctrl+,)"
          >
            ⚙️
          </button>
        </div>
      </div>
    </aside>
  );
}
