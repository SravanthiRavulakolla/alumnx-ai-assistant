import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Paperclip,
  Send,
  X,
  Headphones,
  CheckCircle2,
} from 'lucide-react';
import Sidebar from '../components/Sidebar.jsx';
import ChatHeader from '../components/ChatHeader.jsx';
import EmptyState from '../components/EmptyState.jsx';
import MessageBubble from '../components/MessageBubble.jsx';
import ResumeUploadStatus from '../components/ResumeUploadStatus.jsx';
import { api } from '../api/client.js';
import { createSessionId, getOrCreateUserId } from '../utils/format.js';

const UPLOAD_STEPS = [
  'Reading PDF/DOCX in memory (zero disk writes)...',
  'Redacting PII & isolating untrusted resume text...',
  'Running parallel MCP job searches & AI re-ranking...',
];

export default function ChatPage({ darkMode, onToggleTheme }) {
  const [userId] = useState(() => getOrCreateUserId());
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(() => {
    return localStorage.getItem('alumnx_active_session') || createSessionId();
  });
  const [activeSession, setActiveSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(null); // { fileName, stepIndex }
  const [error, setError] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [humanHandoff, setHumanHandoff] = useState(null); // modal state

  const fileInputRef = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  const loadSessions = useCallback(
    async (q = '') => {
      try {
        const res = await api.listSessions(userId, q);
        setSessions(res.sessions || []);
      } catch (err) {
        console.warn('Failed to load sessions:', err.message);
      }
    },
    [userId]
  );

  const loadSessionDetail = useCallback(async (sessionId) => {
    try {
      const res = await api.getSession(sessionId);
      setActiveSession(res.session || null);
      setMessages(res.messages || []);
    } catch {
      // Session does not exist yet on backend (fresh chat)
      setActiveSession({
        sessionId,
        title: 'New Conversation',
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalCostUsd: 0,
      });
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSessions(searchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, loadSessions]);

  useEffect(() => {
    if (!activeSessionId) return;
    localStorage.setItem('alumnx_active_session', activeSessionId);
    loadSessionDetail(activeSessionId);
  }, [activeSessionId, loadSessionDetail]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, uploading]);

  const handleNewChat = () => {
    const newId = createSessionId();
    setActiveSessionId(newId);
    setActiveSession({
      sessionId: newId,
      title: 'New Conversation',
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCostUsd: 0,
    });
    setMessages([]);
    setError('');
    setMobileSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const handleSelectSession = (sessionId) => {
    if (sessionId === activeSessionId) return;
    setActiveSessionId(sessionId);
    setError('');
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await api.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
      if (sessionId === activeSessionId) {
        handleNewChat();
      }
    } catch (err) {
      setError(`Could not delete conversation: ${err.message}`);
    }
  };

  const handleSendMessage = async (textOverride) => {
    const text = (textOverride ?? inputText).trim();
    if (!text || sending || uploading) return;

    setError('');
    if (textOverride === undefined) setInputText('');
    setSending(true);

    // Optimistic user bubble
    const tempId = `temp_${Date.now()}`;
    const optimistic = {
      _id: tempId,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const res = await api.sendMessage({
        sessionId: activeSessionId,
        userId,
        message: text,
      });

      setMessages((prev) => [
        ...prev.filter((m) => m._id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
      setActiveSession(res.session);
      loadSessions(searchQuery);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      setError(err.message || 'Failed to send message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploading || sending) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf') && !lowerName.endsWith('.docx')) {
      setError('Only PDF (.pdf) and Word (.docx) resumes are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Resume file must be 5MB or smaller.');
      return;
    }

    setError('');
    setUploading({ fileName: file.name, stepIndex: 0 });

    const stepTimer1 = setTimeout(() => {
      setUploading((prev) => (prev ? { ...prev, stepIndex: 1 } : prev));
    }, 1200);
    const stepTimer2 = setTimeout(() => {
      setUploading((prev) => (prev ? { ...prev, stepIndex: 2 } : prev));
    }, 2800);

    try {
      const res = await api.uploadResume({
        sessionId: activeSessionId,
        userId,
        file,
        note: inputText.trim(),
      });
      setInputText('');
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setActiveSession(res.session);
      loadSessions(searchQuery);
    } catch (err) {
      setError(err.message || 'Resume analysis failed. Please try another PDF/DOCX.');
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setUploading(null);
    }
  };

  const handleFeedback = async (messageId, feedback) => {
    try {
      const res = await api.submitFeedback(messageId, feedback);
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, humanFeedback: feedback } : m))
      );
      if (res.humanFeedbackSummary) {
        setActiveSession((prev) =>
          prev ? { ...prev, humanFeedbackSummary: res.humanFeedbackSummary } : prev
        );
      }
    } catch (err) {
      setError(`Could not save feedback: ${err.message}`);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-wa-lightBg dark:bg-wa-darkBg">
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewChat={handleNewChat}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main chat area */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        <ChatHeader
          session={activeSession}
          darkMode={darkMode}
          onToggleTheme={onToggleTheme}
          onOpenSidebar={() => setMobileSidebarOpen(true)}
        />

        {/* Messages canvas */}
        <div className="flex-1 overflow-y-auto wa-wallpaper-light py-4">
          {messages.length === 0 ? (
            <EmptyState
              onSelectPrompt={(prompt) => handleSendMessage(prompt)}
              onTriggerUpload={() => fileInputRef.current?.click()}
            />
          ) : (
            <div className="max-w-4xl mx-auto space-y-3.5">
              {messages.map((msg) => (
                <MessageBubble
                  key={msg._id}
                  message={msg}
                  onFeedback={handleFeedback}
                  onTalkToHuman={(m) => setHumanHandoff(m)}
                />
              ))}

              {sending && (
                <div className="flex justify-start px-2 sm:px-4">
                  <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl rounded-tl-sm bg-white dark:bg-wa-darkIn border border-slate-100 dark:border-wa-darkBorder shadow-sm text-xs text-slate-600 dark:text-slate-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-wa-green" />
                    <span>Thinking with grounded KB...</span>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Inline resume upload progress */}
        {uploading && (
          <div className="max-w-4xl mx-auto w-full pt-2 bg-wa-lightHeader/70 dark:bg-wa-darkHeader/60">
            <ResumeUploadStatus
              fileName={uploading.fileName}
              step={UPLOAD_STEPS[uploading.stepIndex] || UPLOAD_STEPS[0]}
            />
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="flex items-center justify-between gap-2 px-4 py-2 bg-rose-50 dark:bg-rose-950/70 border-t border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError('')}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Bottom composer */}
        <footer className="px-3 sm:px-4 py-2.5 bg-wa-lightHeader dark:bg-wa-darkHeader border-t border-wa-lightBorder dark:border-wa-darkBorder shrink-0">
          <div className="max-w-4xl mx-auto flex items-end gap-2">
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleResumeUpload}
              className="hidden"
            />

            {/* Attach resume button */}
            <button
              type="button"
              disabled={Boolean(uploading) || sending}
              onClick={() => fileInputRef.current?.click()}
              title="Attach resume (PDF or DOCX, max 5MB — parsed in memory)"
              className="p-2.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 transition-colors shrink-0"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            {/* Message box */}
            <div className="flex-1 relative">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                }}
                onKeyDown={handleKeyDown}
                placeholder="Ask about Alumnx AI Labs, search jobs, or attach your resume..."
                disabled={Boolean(uploading)}
                className="w-full resize-none rounded-2xl px-4 py-2.5 bg-white dark:bg-wa-darkSidebar text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 border border-slate-200/80 dark:border-wa-darkBorder focus:outline-none focus:ring-2 focus:ring-wa-green/40 max-h-[120px] leading-snug"
              />
            </div>

            {/* Send button */}
            <button
              type="button"
              disabled={!inputText.trim() || sending || Boolean(uploading)}
              onClick={() => handleSendMessage()}
              aria-label="Send message"
              className="w-10 h-10 rounded-full bg-wa-green hover:bg-wa-greenHover disabled:opacity-40 disabled:hover:bg-wa-green text-white flex items-center justify-center shadow-sm transition-colors shrink-0"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
          <div className="max-w-4xl mx-auto text-[10px] text-center text-slate-400 mt-1.5">
            Attach PDF/DOCX (≤5MB) for in-memory PII-redacted resume analysis • Every answer is strictly grounded in the Alumnx KB
          </div>
        </footer>
      </main>

      {/* Talk to a Human Modal */}
      {humanHandoff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/45" onClick={() => setHumanHandoff(null)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-wa-green flex items-center justify-center">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Connect with Alumnx Team
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    This question has been logged as a KB gap
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHumanHandoff(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 p-3 text-xs text-emerald-900 dark:text-emerald-200 mb-4 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-wa-green" />
              <span>
                We automatically flagged this unanswered question in the Analytics Dashboard so the Alumnx team can add it to the official Knowledge Base.
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 mb-4 leading-relaxed">
              For direct assistance, visit the official Alumnx AI Labs portal or reach out to the program coordinators via your cohort WhatsApp community.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setHumanHandoff(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
              >
                Close
              </button>
              <a
                href="https://alumnx.com"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-lg bg-wa-green hover:bg-wa-greenHover text-white text-xs font-medium transition-colors"
              >
                Visit alumnx.com
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
