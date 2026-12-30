import { Briefcase, FileUp, GraduationCap, ShieldCheck, Users, Sparkles } from 'lucide-react';

const SUGGESTED_QUESTIONS = [
  {
    icon: GraduationCap,
    label: 'Programs & courses',
    text: 'What programs does Alumnx offer?',
  },
  {
    icon: Users,
    label: 'About founders',
    text: 'Tell me about the founders',
  },
  {
    icon: Sparkles,
    label: 'Cohorts & schedule',
    text: 'How do cohorts work at Alumnx AI Labs?',
  },
  {
    icon: Briefcase,
    label: 'AI job search',
    text: 'Search AI Engineer jobs',
  },
];

export default function EmptyState({ onSelectPrompt, onTriggerUpload }) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-4 py-10 text-center max-w-2xl mx-auto">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-lg mb-4">
        <span className="text-2xl font-bold tracking-tight">AX</span>
      </div>

      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mb-2">
        Alumnx AI Labs Assistant
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mb-6 leading-relaxed">
        Ask anything about Alumnx programs, founders, cohorts, or policies with strict source citations — or attach your resume to get AI re-ranked job matches.
      </p>

      {/* Quick reply suggested chips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full mb-5">
        {SUGGESTED_QUESTIONS.map(({ icon: Icon, label, text }) => (
          <button
            key={text}
            type="button"
            onClick={() => onSelectPrompt(text)}
            className="flex items-center gap-3 text-left px-4 py-3 rounded-xl bg-white dark:bg-wa-darkHeader border border-slate-200/80 dark:border-wa-darkBorder hover:border-wa-green dark:hover:border-wa-green hover:shadow-md transition-all group"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-wa-green flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                {label}
              </div>
              <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                {text}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Resume upload callout */}
      <button
        type="button"
        onClick={onTriggerUpload}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-wa-green/10 hover:bg-wa-green/20 text-emerald-800 dark:text-emerald-300 border border-wa-green/30 text-xs sm:text-sm font-medium transition-colors"
      >
        <FileUp className="w-4 h-4" />
        Upload PDF / DOCX resume for hybrid job matching
      </button>

      {/* Trust footer */}
      <div className="flex flex-wrap items-center justify-center gap-4 mt-8 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-wa-green" /> Zero-hallucination RAG
        </span>
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-wa-green" /> In-memory resume parsing
        </span>
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-wa-green" /> PII redacted &amp; MCP allowlisted
        </span>
      </div>
    </div>
  );
}
