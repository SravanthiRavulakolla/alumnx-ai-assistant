import { X, Coins, Clock, Bot, User, BookOpen, ShieldAlert } from 'lucide-react';
import {
  formatInr,
  formatStageLabel,
  formatTime,
  formatTokens,
  formatUsd,
} from '../utils/format.js';

export default function SessionDrawer({ detail, loading, onClose }) {
  if (!detail && !loading) return null;

  const session = detail?.session;
  const messages = detail?.messages || [];
  const tokenLogs = detail?.tokenLogs || [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/45" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-wa-darkSidebar h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-wa-darkBorder">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-wa-darkBorder bg-slate-50 dark:bg-wa-darkHeader">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
              {loading ? 'Loading conversation...' : session?.title || session?.sessionId}
            </h3>
            {session && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {session.sessionId} • {session.dominantCategory || 'General'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Fetching transcript and telemetry...
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Session summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-wa-darkHeader border border-slate-200 dark:border-wa-darkBorder">
                <div className="text-[10px] text-slate-500 uppercase">Messages</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">{messages.length}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-wa-darkHeader border border-slate-200 dark:border-wa-darkBorder">
                <div className="text-[10px] text-slate-500 uppercase">Tokens</div>
                <div className="text-lg font-bold font-mono text-slate-900 dark:text-white">
                  {formatTokens(session?.totalTokens)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-wa-darkHeader border border-slate-200 dark:border-wa-darkBorder">
                <div className="text-[10px] text-slate-500 uppercase">Cost ($)</div>
                <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">
                  {formatUsd(session?.totalCostUsd)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-wa-darkHeader border border-slate-200 dark:border-wa-darkBorder">
                <div className="text-[10px] text-slate-500 uppercase">Cost (₹)</div>
                <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">
                  {formatInr(session?.totalCostUsd)}
                </div>
              </div>
            </div>

            {/* Transcript */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                Conversation Transcript
              </h4>
              <div className="space-y-3">
                {messages.map((m) => (
                  <div
                    key={m._id}
                    className={`p-3 rounded-xl border text-xs ${
                      m.role === 'user'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/50'
                        : 'bg-slate-50 dark:bg-wa-darkHeader border-slate-200 dark:border-wa-darkBorder'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100">
                        {m.role === 'user' ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5 text-wa-green" />}
                        {m.role === 'user' ? 'User' : 'Alumnx Assistant'}
                      </span>
                      <span className="text-[10px] text-slate-400">{formatTime(m.createdAt)}</span>
                    </div>

                    <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {m.content}
                    </p>

                    {m.role === 'assistant' && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t border-slate-200/60 dark:border-wa-darkBorder">
                        {m.category && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                            {m.category}
                          </span>
                        )}
                        {m.humanFeedback && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            Human: {m.humanFeedback}
                          </span>
                        )}
                        {m.aiSentiment && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                            AI: {m.aiSentiment}
                            {typeof m.aiSentimentConfidence === 'number'
                              ? ` (${Math.round(m.aiSentimentConfidence * 100)}%)`
                              : ''}
                          </span>
                        )}
                        {m.isUnanswered && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                            <ShieldAlert className="w-3 h-3" /> Unanswered
                          </span>
                        )}
                        {(m.citations || []).length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                            <BookOpen className="w-3 h-3" /> {m.citations.length} citation(s)
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Stage-wise TokenLog table */}
            {tokenLogs.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-amber-500" /> Stage-Wise Token Logs ({tokenLogs.length})
                </h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-wa-darkBorder">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 dark:bg-wa-darkHeader text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2 font-medium">Stage</th>
                        <th className="px-3 py-2 font-medium text-right">In / Out</th>
                        <th className="px-3 py-2 font-medium text-right">Latency</th>
                        <th className="px-3 py-2 font-medium text-right">Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-wa-darkBorder font-mono">
                      {tokenLogs.map((log) => (
                        <tr key={log._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                          <td className="px-3 py-2 font-sans font-medium text-slate-800 dark:text-slate-200">
                            {formatStageLabel(log.stage)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {log.inputTokens} / {log.outputTokens}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {log.latencyMs}ms
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-400">
                            {formatUsd(log.costUsd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
