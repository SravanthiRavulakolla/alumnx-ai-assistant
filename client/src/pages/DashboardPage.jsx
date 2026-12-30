import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ArrowLeft,
  Clock,
  Coins,
  Cpu,
  MessageSquare,
  MessagesSquare,
  RefreshCw,
  Search,
  AlertTriangle,
  HelpCircle,
  GitCompareArrows,
  Eye,
} from 'lucide-react';
import ThemeToggle from '../components/ThemeToggle.jsx';
import SessionDrawer from '../components/SessionDrawer.jsx';
import { api } from '../api/client.js';
import {
  formatInr,
  formatRelativeDate,
  formatStageLabel,
  formatTokens,
  formatUsd,
} from '../utils/format.js';

const CATEGORY_COLORS = ['#00A884', '#0284C7', '#8B5CF6', '#F59E0B', '#F43F5E', '#64748B'];
const CATEGORIES = ['All', 'Courses/Programs', 'Cohorts', 'Founders/About', 'Resume/Jobs', 'Out-of-Scope', 'General'];

function sentimentBadge(sentiment) {
  if (!sentiment) {
    return <span className="text-[11px] text-slate-400">—</span>;
  }
  const styles = {
    Happy: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
    Neutral: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
    'Not happy': 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium ${styles[sentiment] || 'bg-slate-100 text-slate-600'}`}>
      {sentiment}
    </span>
  );
}

export default function DashboardPage({ darkMode, onToggleTheme }) {
  const [overview, setOverview] = useState(null);
  const [disagreements, setDisagreements] = useState([]);
  const [unanswered, setUnanswered] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionSearch, setSessionSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [ov, dis, un, sess] = await Promise.all([
        api.getOverview(),
        api.getDisagreements(),
        api.getUnanswered(),
        api.getAnalyticsSessions({ q: sessionSearch, category: categoryFilter }),
      ]);
      setOverview(ov);
      setDisagreements(dis.disagreements || []);
      setUnanswered(un.unanswered || []);
      setSessions(sess.sessions || []);
    } catch (err) {
      setError(err.message || 'Could not load analytics data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sessionSearch, categoryFilter]);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const openSessionDrawer = async (sessionId) => {
    setDrawerLoading(true);
    setDrawerDetail(null);
    try {
      const detail = await api.getAnalyticsSessionDetail(sessionId);
      setDrawerDetail(detail);
    } catch (err) {
      setError(`Could not inspect session: ${err.message}`);
    } finally {
      setDrawerLoading(false);
    }
  };

  const kpis = overview?.kpis || {};
  const pricing = overview?.pricing || {};
  const sentimentData = overview?.sentimentComparison || [];
  const categoryData = overview?.categoryDistribution || [];
  const stageData = (overview?.stageBreakdown || []).map((s) => ({
    ...s,
    label: formatStageLabel(s.stage),
  }));

  const axisColor = darkMode ? '#94A3B8' : '#475569';
  const gridColor = darkMode ? '#2A3942' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#111B21' : '#FFFFFF',
    borderColor: darkMode ? '#2A3942' : '#E2E8F0',
    color: darkMode ? '#F1F5F9' : '#0F172A',
    borderRadius: '10px',
    fontSize: '12px',
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-wa-darkBg text-slate-900 dark:text-slate-100">
      {/* Sticky header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-wa-darkHeader/95 backdrop-blur border-b border-slate-200 dark:border-wa-darkBorder">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[64px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-wa-darkBorder hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-medium transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Chat
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold truncate">
                Alumnx AI Labs — Analytics Dashboard
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Dual-Layer Feedback • Stage-Wise Cost Telemetry ({pricing.model || 'gemini-3.1-flash-lite'})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadAll(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-wa-green hover:bg-wa-greenHover text-white text-xs font-medium disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <ThemeToggle darkMode={darkMode} onToggle={onToggleTheme} />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && !overview ? (
          <div className="py-24 text-center text-sm text-slate-500">
            Loading telemetry from MongoDB Atlas...
          </div>
        ) : (
          <>
            {/* KPI Row */}
            <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              <KpiCard
                icon={MessagesSquare}
                label="Conversations"
                value={(kpis.totalConversations || 0).toLocaleString()}
                sub={`${kpis.unansweredCount || 0} unanswered turn(s)`}
                accent="emerald"
              />
              <KpiCard
                icon={MessageSquare}
                label="Total Messages"
                value={(kpis.totalMessages || 0).toLocaleString()}
                sub={`${kpis.disagreementCount || 0} sentiment disagreement(s)`}
                accent="sky"
              />
              <KpiCard
                icon={Cpu}
                label="Total Tokens"
                value={formatTokens(kpis.totalTokens)}
                sub={`In: ${formatTokens(kpis.totalInputTokens)} • Out: ${formatTokens(kpis.totalOutputTokens)}`}
                accent="violet"
              />
              <KpiCard
                icon={Coins}
                label="Total Cost"
                value={formatUsd(kpis.totalCostUsd)}
                sub={`${formatInr(kpis.totalCostUsd, pricing.usdToInr)} INR`}
                accent="amber"
              />
              <KpiCard
                icon={Clock}
                label="Avg Latency"
                value={`${kpis.avgLatencyMs || 0} ms`}
                sub={`${kpis.totalLlmCalls || 0} LLM call(s)`}
                accent="rose"
                className="col-span-2 lg:col-span-1"
              />
            </section>

            {/* Charts Row 1: Dual-Layer Sentiment + Category Distribution */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Human vs AI Sentiment */}
              <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Human Provided vs AI Evaluated Sentiment
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Side-by-side comparison clearly separating explicit user taps from automated LLM evaluation
                    </p>
                  </div>
                </div>

                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sentimentData} margin={{ top: 5, right: 16, left: -12, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis dataKey="sentiment" stroke={axisColor} tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} stroke={axisColor} tick={{ fontSize: 12 }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="human" name="Human Provided" fill="#00A884" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="ai" name="AI Evaluated" fill="#0284C7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category Distribution */}
              <div className="rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-5 shadow-sm">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Question Category Distribution
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                  Automated classification across turns
                </p>

                {categoryData.length === 0 ? (
                  <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
                    No classified turns yet
                  </div>
                ) : (
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryData}
                          dataKey="count"
                          nameKey="category"
                          cx="50%"
                          cy="45%"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={3}
                        >
                          {categoryData.map((entry, idx) => (
                            <Cell key={entry.category} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </section>

            {/* Stage-Wise Token & Cost Breakdown */}
            <section className="rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Stage-Wise Token &amp; Cost Breakdown
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Exact telemetry across intent routing, RAG answer, resume extraction, job re-ranking, and sentiment eval
                  </p>
                </div>
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-slate-100 dark:bg-wa-darkHeader text-slate-600 dark:text-slate-300">
                  In: ${pricing.inputCostPer1M ?? 0.25}/1M • Out: ${pricing.outputCostPer1M ?? 1.50}/1M
                </span>
              </div>

              {stageData.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No token telemetry recorded yet. Start a chat to populate stage costs.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-center">
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stageData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                        <XAxis type="number" stroke={axisColor} tick={{ fontSize: 11 }} />
                        <YAxis dataKey="label" type="category" width={120} stroke={axisColor} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="inputTokens" name="Input Tokens" stackId="a" fill="#8B5CF6" />
                        <Bar dataKey="outputTokens" name="Output Tokens" stackId="a" fill="#00A884" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-wa-darkBorder">
                        <tr>
                          <th className="py-2 pr-3">Stage</th>
                          <th className="py-2 px-2 text-right">Calls</th>
                          <th className="py-2 px-2 text-right">Tokens</th>
                          <th className="py-2 px-2 text-right">Avg ms</th>
                          <th className="py-2 pl-2 text-right">Cost ($ / ₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-wa-darkBorder font-mono text-[11px]">
                        {stageData.map((s) => (
                          <tr key={s.stage}>
                            <td className="py-2 pr-3 font-sans font-medium text-slate-800 dark:text-slate-200">
                              {s.label}
                            </td>
                            <td className="py-2 px-2 text-right">{s.calls}</td>
                            <td className="py-2 px-2 text-right">{formatTokens(s.totalTokens)}</td>
                            <td className="py-2 px-2 text-right text-slate-500">{s.avgLatencyMs}</td>
                            <td className="py-2 pl-2 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {formatUsd(s.costUsd)} / {formatInr(s.costUsd, pricing.usdToInr)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            {/* Disagreement View + Unanswered KB Gaps */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Disagreement View */}
              <div className="rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <GitCompareArrows className="w-4 h-4 text-amber-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Sentiment Disagreement View ({disagreements.length})
                  </h2>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                  Turns where explicit Human feedback differs from AI-evaluated sentiment
                </p>

                {disagreements.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 rounded-xl bg-slate-50 dark:bg-wa-darkHeader/40">
                    No disagreements recorded yet — Human and AI evaluations are aligned!
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                    {disagreements.map((d) => (
                      <div
                        key={d.messageId}
                        className="p-3 rounded-xl border border-amber-200/80 dark:border-amber-800/40 bg-amber-50/40 dark:bg-amber-950/20 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                            {d.userQuestion}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatRelativeDate(d.createdAt)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 my-1.5">
                          <span className="text-[10px] text-slate-500">Human:</span>
                          {sentimentBadge(d.humanFeedback)}
                          <span className="text-slate-300">≠</span>
                          <span className="text-[10px] text-slate-500">AI:</span>
                          {sentimentBadge(d.aiSentiment)}
                        </div>
                        {d.aiSentimentReason && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 italic">
                            AI reason: {d.aiSentimentReason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Unanswered Questions (KB Gaps) */}
              <div className="rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <HelpCircle className="w-4 h-4 text-rose-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Unanswered Questions / KB Gaps ({unanswered.length})
                  </h2>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                  Queries that scored below threshold or triggered grounded refusal — prioritize adding these to the KB
                </p>

                {unanswered.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 rounded-xl bg-slate-50 dark:bg-wa-darkHeader/40">
                    No unanswered questions logged yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                    {unanswered.map((u) => (
                      <div
                        key={u.messageId}
                        className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-wa-darkBorder bg-slate-50/70 dark:bg-wa-darkHeader/40 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-slate-100 break-words">
                            {u.question}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {u.category} • {formatRelativeDate(u.createdAt)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openSessionDrawer(u.sessionId)}
                          className="shrink-0 text-[10px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          Inspect
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Conversation-Level Drill-Down Table */}
            <section className="rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Conversation Drill-Down ({sessions.length})
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Click any row to inspect full transcript, citations, dual-layer feedback, and TokenLogs
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={sessionSearch}
                      onChange={(e) => setSessionSearch(e.target.value)}
                      placeholder="Search session or title..."
                      className="pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-wa-darkHeader border border-slate-200 dark:border-wa-darkBorder focus:outline-none focus:ring-2 focus:ring-wa-green/40"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-wa-darkHeader border border-slate-200 dark:border-wa-darkBorder focus:outline-none focus:ring-2 focus:ring-wa-green/40"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-wa-darkBorder">
                    <tr>
                      <th className="py-2.5 pr-3">Session</th>
                      <th className="py-2.5 px-2 text-center">Msgs</th>
                      <th className="py-2.5 px-2">Category</th>
                      <th className="py-2.5 px-2">Human Feedback</th>
                      <th className="py-2.5 px-2">AI Sentiment</th>
                      <th className="py-2.5 px-2 text-right">Tokens</th>
                      <th className="py-2.5 px-2 text-right">Cost ($ / ₹)</th>
                      <th className="py-2.5 pl-2 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-wa-darkBorder">
                    {sessions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          No matching conversations found.
                        </td>
                      </tr>
                    ) : (
                      sessions.map((s) => (
                        <tr
                          key={s.sessionId}
                          onClick={() => openSessionDrawer(s.sessionId)}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <td className="py-2.5 pr-3 max-w-[220px]">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {s.title || 'New Conversation'}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 truncate">
                              {s.sessionId}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono">
                            {s.messageCount || 0}
                          </td>
                          <td className="py-2.5 px-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-wa-darkHeader text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {s.dominantCategory || 'General'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2">
                            {sentimentBadge(s.humanFeedbackSummary?.dominant)}
                          </td>
                          <td className="py-2.5 px-2">
                            {sentimentBadge(s.aiSentiment)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono">
                            {formatTokens(s.totalTokens)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {formatUsd(s.totalCostUsd)} / {formatInr(s.totalCostUsd, pricing.usdToInr)}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSessionDrawer(s.sessionId);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-wa-darkHeader hover:bg-wa-green hover:text-white transition-colors"
                            >
                              <Eye className="w-3 h-3" /> View
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <SessionDrawer
        detail={drawerDetail}
        loading={drawerLoading}
        onClose={() => {
          setDrawerDetail(null);
          setDrawerLoading(false);
        }}
      />
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, sub, accent, className = '' }) {
  const accentMap = {
    emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    sky: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
    violet: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    rose: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  };

  return (
    <div
      className={`rounded-2xl bg-white dark:bg-wa-darkSidebar border border-slate-200 dark:border-wa-darkBorder p-4 shadow-sm ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
          {label}
        </span>
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${accentMap[accent] || accentMap.emerald}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white tracking-tight">
        {value}
      </div>
      {sub && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
          {sub}
        </div>
      )}
    </div>
  );
}
