import { Plus, Search, Trash2, MessageSquare, X, Sparkles } from 'lucide-react';
import { formatRelativeDate, formatUsd } from '../utils/format.js';

export default function Sidebar({
  sessions = [],
  activeSessionId,
  searchQuery,
  onSearchChange,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  mobileOpen,
  onCloseMobile,
}) {
  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 flex flex-col w-[300px] sm:w-[320px] shrink-0 bg-white dark:bg-wa-darkSidebar border-r border-wa-lightBorder dark:border-wa-darkBorder transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 h-[64px] bg-wa-lightHeader dark:bg-wa-darkHeader border-b border-wa-lightBorder dark:border-wa-darkBorder">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-wa-green flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Alumnx Chats
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {sessions.length} conversation{sessions.length === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onNewChat}
              title="New Chat"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-wa-green hover:bg-wa-greenHover text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 lg:hidden"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search input */}
        <div className="px-3 py-2.5 border-b border-wa-lightBorder dark:border-wa-darkBorder">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-wa-lightHeader dark:bg-wa-darkHeader text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-wa-green/40"
            />
          </div>
        </div>

        {/* Session list */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-wa-darkBorder/60">
          {sessions.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No conversations yet. Start a chat to ask about Alumnx AI Labs or match your resume to jobs.
              </p>
            </div>
          ) : (
            sessions.map((s) => {
              const isActive = s.sessionId === activeSessionId;
              const totalTokens = (s.totalInputTokens || 0) + (s.totalOutputTokens || 0);

              return (
                <div
                  key={s.sessionId}
                  onClick={() => {
                    onSelectSession(s.sessionId);
                    onCloseMobile?.();
                  }}
                  className={`group flex items-start justify-between gap-2 px-3.5 py-3 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-wa-lightHeader dark:bg-wa-darkHeader/90'
                      : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold ${
                        isActive
                          ? 'bg-wa-green text-white'
                          : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {(s.title || 'N').charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {s.title || 'New Conversation'}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeDate(s.updatedAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">{s.dominantCategory || 'General'}</span>
                        {totalTokens > 0 && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[10px]">{formatUsd(s.totalCostUsd)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(s.sessionId);
                    }}
                    title="Delete conversation"
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom brand note */}
        <div className="px-4 py-2.5 border-t border-wa-lightBorder dark:border-wa-darkBorder bg-slate-50/70 dark:bg-wa-darkHeader/40 text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>Strict RAG + MCP Allowlist</span>
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Secure
          </span>
        </div>
      </aside>
    </>
  );
}
