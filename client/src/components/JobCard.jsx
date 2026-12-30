import { Building2, ExternalLink, MapPin, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';

function scoreBadgeStyle(score) {
  if (score >= 80) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60';
  }
  if (score >= 60) {
    return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700/60';
  }
  return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600';
}

export default function JobCard({ job }) {
  const score = Math.round(Number(job.matchScore) || 0);
  const hasUrl = Boolean(job.url && /^https?:\/\//i.test(job.url));

  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-wa-darkBorder bg-slate-50/90 dark:bg-wa-darkSidebar/90 p-3.5 shadow-sm hover:border-wa-green/70 transition-colors">
      {/* Header row */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
            {job.title}
          </h4>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Building2 className="w-3 h-3" /> {job.company || 'Alumnx Partner'}
            </span>
            {job.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3" /> {job.location}
              </span>
            )}
          </div>
        </div>

        <span
          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${scoreBadgeStyle(
            score
          )}`}
        >
          <Sparkles className="w-3 h-3" />
          {score}% match
        </span>
      </div>

      {/* Why it fits */}
      {job.fitReason && (
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed mb-2.5">
          {job.fitReason}
        </p>
      )}

      {/* Matched skills */}
      {Array.isArray(job.matchedSkills) && job.matchedSkills.length > 0 && (
        <div className="mb-2">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 mb-1">
            <CheckCircle2 className="w-3 h-3" /> Matched Skills
          </div>
          <div className="flex flex-wrap gap-1">
            {job.matchedSkills.map((skill) => (
              <span
                key={skill}
                className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Missing skills to gain */}
      {Array.isArray(job.missingSkills) && job.missingSkills.length > 0 && (
        <div className="mb-2.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-1">
            <AlertCircle className="w-3 h-3" /> Skills to Gain
          </div>
          <div className="flex flex-wrap gap-1">
            {job.missingSkills.map((skill) => (
              <span
                key={skill}
                className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Footer: source tags + portal link */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-wa-darkBorder/80">
        <div className="flex flex-wrap gap-1">
          {(job.sourceTools || []).map((tool) => (
            <span
              key={tool}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300"
            >
              {tool}
            </span>
          ))}
        </div>

        {hasUrl ? (
          <a
            href={job.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-wa-green hover:bg-wa-greenHover text-white text-[11px] font-medium transition-colors"
          >
            View on Portal
            <ExternalLink className="w-3 h-3" />
          </a>
        ) : (
          <span className="text-[10px] text-slate-400">Link unavailable</span>
        )}
      </div>
    </div>
  );
}
