import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Coins,
  FileText,
  Frown,
  Headphones,
  Meh,
  ShieldAlert,
  Smile,
  Check,
  CheckCheck,
} from 'lucide-react';
import JobCard from './JobCard.jsx';
import {
  formatBytes,
  formatInr,
  formatStageLabel,
  formatTime,
  formatTokens,
  formatUsd,
} from '../utils/format.js';

const FEEDBACK_OPTIONS = [
  { value: 'Happy', label: 'Happy', icon: Smile, activeClass: 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700' },
  { value: 'Neutral', label: 'Neutral', icon: Meh, activeClass: 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700' },
  { value: 'Not happy', label: 'Not happy', icon: Frown, activeClass: 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-700' },
];

export default function MessageBubble({
  message,
  onFeedback,
  onTalkToHuman,
}) {
  const [showTokens, setShowTokens] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const isUser = message.role === 'user';
  const citations = message.citations || [];
  const jobs = message.jobs || [];
  const tokenBreakdown = message.tokenBreakdown || [];
  const attachments = message.attachments || [];

  const msgInputTokens = tokenBreakdown.reduce((s, t) => s + (t.inputTokens || 0), 0);
  const msgOutputTokens = tokenBreakdown.reduce((s, t) => s + (t.outputTokens || 0), 0);
  const msgTotalTokens = msgInputTokens + msgOutputTokens;
  const msgCostUsd = tokenBreakdown.reduce((s, t) => s + (t.costUsd || 0), 0);

  const handleFeedback = async (value) => {
    if (submittingFeedback || !message._id) return;
    setSubmittingFeedback(true);
    try {
      await onFeedback(message._id, value);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end px-2 sm:px-4">
        <div className="max-w-[85%] sm:max-w-[70%] rounded-2xl rounded-tr-sm bg-wa-lightOut dark:bg-wa-darkOut text-slate-900 dark:text-slate-100 px-3.5 py-2 shadow-sm">
          {attachments.length > 0 && (
            <div className="mb-2 space-y-1">
              {attachments.map((att, idx) => (
                <div
                  key={`${att.fileName}-${idx}`}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-black/20 text-xs"
                >
                  <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{att.fileName}</div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-300">
                      {formatBytes(att.sizeBytes)}
                      {att.redactedPiiCount > 0 ? ` • ${att.redactedPiiCount} PII scrubbed` : ''}
                      {att.extractedSkillsCount > 0 ? ` • ${att.extractedSkillsCount} skills` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>

          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500 dark:text-emerald-200/70">
            <span>{formatTime(message.createdAt)}</span>
            <CheckCheck className="w-3.5 h-3.5 text-sky-500 dark:text-sky-300" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start px-2 sm:px-4">
      <div className="max-w-[92%] sm:max-w-[82%] lg:max-w-[74%] flex flex-col gap-1.5">
        {/* Main bubble */}
        <div className="rounded-2xl rounded-tl-sm bg-white dark:bg-wa-darkIn text-slate-900 dark:text-slate-100 px-3.5 py-2.5 shadow-sm border border-slate-100 dark:border-wa-darkBorder/60">
          {/* Security notice if blocked tool / injection flagged */}
          {Array.isArray(message.securityFlags) && message.securityFlags.length > 0 && (
            <div className="flex items-center gap-1.5 px-2 py-1 mb-2 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[10px] text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Security guard active: untrusted input isolated / read-only allowlist enforced.</span>
            </div>
          )}

          <div className="chat-markdown text-sm leading-relaxed break-words">
            <ReactMarkdown
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>

          {/* Job recommendation cards */}
          {jobs.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2.5">
              {jobs.map((job, idx) => (
                <JobCard key={`${job.jobId || job.url || job.title}-${idx}`} job={job} />
              ))}
            </div>
          )}

          {/* Citation pills */}
          {citations.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-slate-100 dark:border-wa-darkBorder/60">
              {citations.map((cit, idx) => (
                <span
                  key={`${cit.section}-${cit.title}-${idx}`}
                  title={`Cosine similarity score: ${cit.score}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60"
                >
                  <BookOpen className="w-2.5 h-2.5 shrink-0" />
                  <span>{cit.title || cit.section}</span>
                  <span className="font-mono opacity-75">({Number(cit.score).toFixed(2)})</span>
                </span>
              ))}
            </div>
          )}

          {/* Talk to a Human button when unanswered */}
          {message.isUnanswered && (
            <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-wa-darkBorder/60">
              <button
                type="button"
                onClick={() => onTalkToHuman?.(message)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-wa-green hover:bg-slate-800 dark:hover:bg-wa-greenHover text-white text-xs font-medium transition-colors"
              >
                <Headphones className="w-3.5 h-3.5" />
                Talk to a Human
              </button>
            </div>
          )}

          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-400">
            <span>{formatTime(message.createdAt)}</span>
            <Check className="w-3 h-3 opacity-60" />
          </div>
        </div>

        {/* Meta toolbar under every AI message: Feedback + Collapsible Token Breakdown */}
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          {/* Human Provided feedback buttons */}
          <div className="inline-flex items-center gap-1">
            {FEEDBACK_OPTIONS.map(({ value, label, icon: Icon, activeClass }) => {
              const selected = message.humanFeedback === value;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={submittingFeedback}
                  onClick={() => handleFeedback(value)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                    selected
                      ? activeClass
                      : 'bg-white/80 dark:bg-wa-darkHeader/80 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-wa-darkBorder hover:border-slate-300 dark:hover:border-slate-500'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Collapsible Stage-Wise Token & Cost pill */}
          {tokenBreakdown.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTokens((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/80 dark:bg-wa-darkHeader/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-wa-darkBorder hover:border-wa-green/60 transition-colors"
            >
              <Coins className="w-3 h-3 text-amber-500" />
              <span>{formatTokens(msgTotalTokens)} tok</span>
              <span>•</span>
              <span className="text-emerald-700 dark:text-emerald-400">{formatUsd(msgCostUsd)}</span>
              <span className="opacity-70">({formatInr(msgCostUsd)})</span>
              {showTokens ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>

        {/* Expanded Stage-Wise Telemetry Drawer */}
        {showTokens && tokenBreakdown.length > 0 && (
          <div className="mx-1 rounded-xl bg-white/95 dark:bg-wa-darkHeader/95 border border-slate-200 dark:border-wa-darkBorder p-2.5 text-[11px] shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[10px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-wa-darkBorder">
                  <th className="py-1 pr-3 font-medium">Stage</th>
                  <th className="py-1 pr-3 font-medium">Model</th>
                  <th className="py-1 pr-3 font-medium text-right">In / Out</th>
                  <th className="py-1 pr-3 font-medium text-right">Latency</th>
                  <th className="py-1 font-medium text-right">Cost ($ / ₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-wa-darkBorder/60 font-mono text-[10px]">
                {tokenBreakdown.map((t, idx) => (
                  <tr key={`${t.stage}-${idx}`}>
                    <td className="py-1 pr-3 font-sans font-medium text-slate-700 dark:text-slate-200">
                      {formatStageLabel(t.stage)}
                    </td>
                    <td className="py-1 pr-3 text-slate-500 dark:text-slate-400">{t.model}</td>
                    <td className="py-1 pr-3 text-right text-slate-700 dark:text-slate-200">
                      {t.inputTokens} / {t.outputTokens}
                    </td>
                    <td className="py-1 pr-3 text-right text-slate-500 dark:text-slate-400">
                      {t.latencyMs}ms
                    </td>
                    <td className="py-1 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatUsd(t.costUsd)} / {formatInr(t.costUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
