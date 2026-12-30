export const USD_TO_INR = 93.73;

export function getOrCreateUserId() {
  const key = 'alumnx_user_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `usr_${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export function createSessionId() {
  return `sess_${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`}`;
}

export function formatTokens(n = 0) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 10_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString();
}

export function formatUsd(usd = 0) {
  const val = Number(usd) || 0;
  if (val === 0) return '$0.0000';
  if (val < 0.0001) return `$${val.toFixed(6)}`;
  return `$${val.toFixed(4)}`;
}

export function formatInr(usd = 0, rate = USD_TO_INR) {
  const inr = (Number(usd) || 0) * rate;
  if (inr === 0) return '₹0.00';
  if (inr < 0.01) return `₹${inr.toFixed(4)}`;
  return `₹${inr.toFixed(2)}`;
}

export function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatRelativeDate(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatStageLabel(stage = '') {
  const map = {
    intent_routing: 'Intent Routing',
    kb_rag_answer: 'KB RAG Answer',
    resume_extraction: 'Resume Extraction',
    job_reranking: 'Job Re-Ranking',
    ai_sentiment_eval: 'AI Sentiment Eval',
  };
  return map[stage] || stage;
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
