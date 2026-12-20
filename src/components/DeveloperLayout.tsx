import { useState, useEffect, lazy, Suspense } from 'react';
import { useApp } from '../context/AppContext';
import { Sidebar } from './Sidebar';
import { ChatView } from './ChatView';
import { DiffViewerModal } from './DiffViewerModal';
import { AgentOrchestrator } from '../services/agentOrchestrator';
import type { WorkspaceTreeItem, ProjectMetadata, AgentPlan, FileDiff, AgentPermissionLevel } from '../types';

const MemoryManagerModal = lazy(() => import('./MemoryManagerModal').then(m => ({ default: m.MemoryManagerModal })));
const InteractiveCanvasModal = lazy(() => import('./InteractiveCanvasModal').then(m => ({ default: m.InteractiveCanvasModal })));
const ImageGenModal = lazy(() => import('./ImageGenModal').then(m => ({ default: m.ImageGenModal })));

export function DeveloperLayout() {
  const { state, dispatch } = useApp();

  // Agent & Workspace State
  const [permissionLevel, setPermissionLevel] = useState<AgentPermissionLevel>('full_agent');
  const [agentPlan, setAgentPlan] = useState<AgentPlan | null>(null);
  const [activeDiff, setActiveDiff] = useState<FileDiff | null>(null);
  const [isDiffOpen, setIsDiffOpen] = useState(false);

  // Secondary Tools Modals State
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);
  const [isCanvasOpen, setIsCanvasOpen] = useState(false);
  const [isImageGenOpen, setIsImageGenOpen] = useState(false);

  // Agent Orchestrator instance
  const [orchestrator] = useState(() => new AgentOrchestrator(
    permissionLevel,
    (plan) => setAgentPlan(plan),
    (diff) => {
      setActiveDiff(diff);
      setIsDiffOpen(true);
    }
  ));

  useEffect(() => {
    orchestrator.setPermissionLevel(permissionLevel);
  }, [permissionLevel, orchestrator]);

  // Trigger agent planning from chat prompt
  const handleAgentTask = (prompt: string) => {
    const plan = orchestrator.createPlan(prompt);
    setAgentPlan(plan);
    orchestrator.executeNextStep();
  };

  return (
    <div className="nova-desktop-layout">
      {/* ── 1. Modern Sidebar ── */}
      <Sidebar
        onOpenTools={() => dispatch({ type: 'SET_PRODUCTIVITY_OPEN', open: true })}
        onOpenMemory={() => setIsMemoryOpen(true)}
        onOpenScreenGuide={() => dispatch({ type: 'SET_SCREEN_GUIDE_OPEN', open: true })}
        onOpenCanvas={() => setIsCanvasOpen(true)}
        onOpenImageGen={() => setIsImageGenOpen(true)}
      />

      {/* ── 2. Center Conversation Workspace ── */}
      <main className="nova-main-workspace">
        <ChatView
          onAgentPrompt={handleAgentTask}
          onOpenImageGen={() => setIsImageGenOpen(true)}
          onOpenCanvas={() => setIsCanvasOpen(true)}
          onOpenMemory={() => setIsMemoryOpen(true)}
        />
      </main>

      {/* ── 3. Tool Modals ── */}
      <Suspense fallback={null}>
        {isMemoryOpen && (
          <MemoryManagerModal
            isOpen={isMemoryOpen}
            onClose={() => setIsMemoryOpen(false)}
          />
        )}
        {isCanvasOpen && (
          <InteractiveCanvasModal
            isOpen={isCanvasOpen}
            onClose={() => setIsCanvasOpen(false)}
          />
        )}
        {isImageGenOpen && (
          <ImageGenModal
            isOpen={isImageGenOpen}
            onClose={() => setIsImageGenOpen(false)}
          />
        )}
        <DiffViewerModal
          isOpen={isDiffOpen}
          diff={activeDiff}
          onAccept={() => setIsDiffOpen(false)}
          onReject={() => setIsDiffOpen(false)}
          onClose={() => setIsDiffOpen(false)}
        />
      </Suspense>
    </div>
  );
}
