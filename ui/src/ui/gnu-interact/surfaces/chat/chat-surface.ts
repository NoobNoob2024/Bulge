import { html } from "lit";
import { buildAgentMainSessionKey } from "../../../../../../src/core/routing/session-key.js";
import { refreshChatAvatar } from "../../shell/app-chat.ts";
import type { AppViewState } from "../../shell/app-view-state.ts";
import { loadChatHistory } from "./controllers/chat.ts";
import { renderChat } from "./chat.ts";

export function renderChatSurface(params: {
  state: AppViewState;
  chatFocus: boolean;
  showThinking: boolean;
  showToolCalls: boolean;
  chatDisabledReason: string | null;
  chatAvatarUrl: string | null;
  onRequestUpdate?: () => void;
}) {
  const {
    state,
    chatFocus,
    showThinking,
    showToolCalls,
    chatDisabledReason,
    chatAvatarUrl,
    onRequestUpdate,
  } = params;
  const activeAgentId =
    state.assistantSelectedId ??
    state.assistantRoster?.defaultId ??
    state.assistantRoster?.agents?.[0]?.id ??
    "main";
  return html`${renderChat({
    sessionKey: state.sessionKey,
    onSessionKeyChange: (next) => {
      state.sessionKey = next;
      state.chatMessage = "";
      state.chatAttachments = [];
      state.chatStream = null;
      state.chatStreamStartedAt = null;
      state.chatRunId = null;
      state.chatQueue = [];
      state.resetToolStream();
      state.resetChatScroll();
      state.applySettings({
        ...state.settings,
        sessionKey: next,
        lastActiveSessionKey: next,
      });
      void state.loadAssistantIdentity();
      void loadChatHistory(state);
      void refreshChatAvatar(state);
    },
    thinkingLevel: state.chatThinkingLevel,
    showThinking,
    showToolCalls,
    loading: state.chatLoading,
    sending: state.chatSending,
    compactionStatus: state.compactionStatus,
    fallbackStatus: state.fallbackStatus,
    assistantAvatarUrl: chatAvatarUrl,
    messages: state.chatMessages,
    toolMessages: state.chatToolMessages,
    streamSegments: state.chatStreamSegments,
    stream: state.chatStream,
    streamStartedAt: state.chatStreamStartedAt,
    draft: state.chatMessage,
    queue: state.chatQueue,
    connected: state.connected,
    canSend: state.connected,
    disabledReason: chatDisabledReason,
    error: state.lastError,
    sessions: state.chatSessionRoster,
    focusMode: chatFocus,
    onRefresh: () => {
      state.resetToolStream();
      return Promise.all([loadChatHistory(state), refreshChatAvatar(state)]);
    },
    onToggleFocusMode: () => {
      if (state.onboarding) {
        return;
      }
      state.applySettings({
        ...state.settings,
        chatFocusMode: !state.settings.chatFocusMode,
      });
    },
    getDraft: () => state.chatMessage,
    onDraftChange: (next) => {
      state.chatMessage = next;
    },
    onRequestUpdate,
    onSend: () => state.handleSendChat(),
    onAbort: () => {
      void state.handleAbortChat();
    },
    onQueueRemove: (id) => state.removeQueuedMessage(id),
    onNewSession: () => {
      void state.handleSendChat("/new", { restoreDraft: true });
    },
    onClearHistory: async () => {
      if (!state.client || !state.connected) {
        return;
      }
      try {
        await state.client.request("sessions.reset", { key: state.sessionKey });
        state.chatMessages = [];
        state.chatStream = null;
        state.chatRunId = null;
        await loadChatHistory(state);
      } catch (err) {
        state.lastError = String(err);
      }
    },
    assistantRoster: state.assistantRoster,
    currentAgentId: activeAgentId,
    onAgentChange: (agentId) => {
      state.sessionKey = buildAgentMainSessionKey({ agentId });
      state.chatMessages = [];
      state.chatStream = null;
      state.chatRunId = null;
      state.applySettings({
        ...state.settings,
        sessionKey: state.sessionKey,
        lastActiveSessionKey: state.sessionKey,
      });
      void loadChatHistory(state);
      void state.loadAssistantIdentity();
    },
    onSessionSelect: (sessionKey) => {
      state.setSessionKey(sessionKey);
      state.chatMessages = [];
      void loadChatHistory(state);
      void state.loadAssistantIdentity();
    },
    onOpenSidebar: (content) => {
      state.handleOpenSidebar(content);
    },
    onCloseSidebar: () => {
      state.handleCloseSidebar();
    },
    onSplitRatioChange: (ratio) => {
      state.handleSplitRatioChange(ratio);
    },
    onChatScroll: (event) => {
      state.handleChatScroll(event);
    },
    basePath: state.basePath,
    assistantName: state.assistantName,
    assistantAvatar: state.assistantAvatar,
    sidebarOpen: state.sidebarOpen,
    sidebarContent: state.sidebarContent,
    sidebarError: state.sidebarError,
    splitRatio: state.splitRatio,
    attachments: state.chatAttachments,
    onAttachmentsChange: (attachments) => {
      state.chatAttachments = attachments;
    },
    showNewMessages: state.chatNewMessagesBelow && !state.chatManualRefreshInFlight,
    onScrollToBottom: () => {
      state.scrollToBottom();
    },
    canAbort: Boolean(state.chatRunId),
  })}`;
}
