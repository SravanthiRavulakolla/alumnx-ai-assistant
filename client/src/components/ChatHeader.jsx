import { BarChart3, Coins, Menu, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import ThemeToggle from './ThemeToggle.jsx';
import { formatInr, formatTokens, formatUsd } from '../utils/format.js';

export default function ChatHeader({
  session,
  darkMode,
  onToggleTheme,
  onOpenSidebar,
}) {
  const totalInput = session?.totalInputTokens || 0;
  const totalOutput = session?.totalOutputTokens || 0;
  const totalTokens = totalInput + totalOutput;
  const totalCostUsd = session?.totalCostUsd || 0;

  return (
    <header className="flex items-center justify-between gap-2 px-3 sm:px-5 h-[64px] shrink-0 bg-wa-lightHeader dark:bg-wa-darkHeader border-b border-wa-lightBorder dark:border-wa-darkBorder">
      {/* Left: Avatar + status */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 lg:hidden"
          aria-label="Open conversations"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative shrink-0">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white font-bold text-sm shadow-sm">
            AX
          </div>
          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-wa-lightHeader dark:border-wa-darkHeader" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
              Alumnx AI Labs
            </h1>
            <ShieldCheck className="w-3.5 h-3.5 text-wa-green shrink-0" title="Grounded RAG + Read-only MCP" />
          </div>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
            online • grounded KB &amp; job matching
          </p>
        </div>
      </div>

      {/* Right: Live token/cost meter + dashboard link + theme */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          title={`Input: ${formatTokens(totalInput)} | Output: ${formatTokens(totalOutput)} | Cost: ${formatUsd(totalCostUsd)} (${formatInr(totalCostUsd)})`}
          className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-wa-darkSidebar border border-slate-200/80 dark:border-wa-darkBorder text-[11px] shadow-sm"
        >
          <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
            {formatTokens(totalTokens)} tok
          </span>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {formatUsd(totalCostUsd)}
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-mono">
            ({formatInr(totalCostUsd)})
          </span>
        </div>

        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-wa-green hover:bg-slate-800 dark:hover:bg-wa-greenHover text-white text-xs font-medium transition-colors shadow-sm"
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Dashboard</span>
        </Link>

        <ThemeToggle darkMode={darkMode} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}
