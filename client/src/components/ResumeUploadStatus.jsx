import { Loader2, ShieldCheck } from 'lucide-react';

export default function ResumeUploadStatus({ fileName, step }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 mx-3 mb-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 shadow-sm">
      <Loader2 className="w-4 h-4 animate-spin text-wa-green shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold truncate">Analyzing {fileName}</div>
        <div className="text-[11px] opacity-80 flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span>{step}</span>
        </div>
      </div>
    </div>
  );
}
