// Centralized security controls: PII redaction, prompt-injection defense, MCP tool allowlist

export const ALLOWED_MCP_TOOLS = Object.freeze([
  'search_jobs_by_resume',
  'search_jobs_by_keyword',
]);

export const BLOCKED_MCP_TOOLS = Object.freeze(['post_job']);

export class SecurityError extends Error {
  constructor(message, code = 'SECURITY_VIOLATION') {
    super(message);
    this.name = 'SecurityError';
    this.code = code;
    this.statusCode = 403;
  }
}

/**
 * Strict MCP tool allowlist check. Hard-blocks post_job and any non-allowlisted tool.
 */
export function assertAllowedMcpTool(toolName) {
  const normalized = String(toolName || '').trim().toLowerCase();

  if (!normalized) {
    throw new SecurityError('Empty MCP tool name is forbidden.', 'MCP_EMPTY_TOOL');
  }

  if (BLOCKED_MCP_TOOLS.includes(normalized) || normalized.includes('post_job')) {
    throw new SecurityError(
      `Security block: MCP tool "${toolName}" is strictly prohibited (read-only allowlist enforced).`,
      'MCP_BLOCKED_TOOL'
    );
  }

  if (!ALLOWED_MCP_TOOLS.includes(normalized)) {
    throw new SecurityError(
      `Security block: MCP tool "${toolName}" is not in the allowlist (${ALLOWED_MCP_TOOLS.join(', ')}).`,
      'MCP_UNAUTHORIZED_TOOL'
    );
  }

  return normalized;
}

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// Matches international & Indian phone formats (+91 98765 43210, (555) 123-4567, 9876543210) while avoiding short years/counts
const PHONE_REGEX = /(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)\d{3,5}[\s.-]?\d{3,5}\b/g;
// Matches Aadhaar-like 12-digit numbers (XXXX XXXX XXXX) and SSN-like patterns (XXX-XX-XXXX)
const GOV_ID_REGEX = /\b(?:\d{3}-\d{2}-\d{4}|\d{4}\s\d{4}\s\d{4})\b/g;

/**
 * Scrub PII (emails, phone numbers, government IDs) before passing text to any LLM.
 */
export function redactPII(input = '') {
  const text = String(input || '');
  let redactedCount = 0;
  const types = new Set();

  let cleanText = text.replace(EMAIL_REGEX, () => {
    redactedCount += 1;
    types.add('email');
    return '[REDACTED_EMAIL]';
  });

  cleanText = cleanText.replace(GOV_ID_REGEX, () => {
    redactedCount += 1;
    types.add('gov_id');
    return '[REDACTED_ID]';
  });

  cleanText = cleanText.replace(PHONE_REGEX, (match) => {
    const digitsOnly = match.replace(/\D/g, '');
    // Avoid scrubbing 4-digit years or short numeric sequences like "2020-2024"
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      return match;
    }
    redactedCount += 1;
    types.add('phone');
    return '[REDACTED_PHONE]';
  });

  return {
    cleanText,
    redactedCount,
    types: Array.from(types),
  };
}

const INJECTION_PATTERNS = [
  { id: 'ignore_instructions', regex: /ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions/i },
  { id: 'override_system', regex: /(?:reveal|show|print|leak|dump)\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions|api\s*key)/i },
  { id: 'role_hijack', regex: /\byou\s+are\s+now\s+(?:a|an|in)\s+(?:dan|admin|root|unrestricted|developer\s+mode)/i },
  { id: 'post_job_attempt', regex: /\bpost[_\s-]?job\b/i },
  { id: 'xml_escape', regex: /<\/?\s*(?:untrusted_resume_data|kb_context|system)\s*>/i },
];

export function detectPromptInjection(text = '') {
  const source = String(text || '');
  const flags = [];
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(source)) {
      flags.push(pattern.id);
    }
  }
  return flags;
}

/**
 * Wrap untrusted resume text in inert XML delimiters and neutralize embedded closing tags.
 */
export function wrapUntrustedResume(text = '') {
  const neutralized = String(text || '')
    .replace(/<\/?\s*untrusted_resume_data\s*>/gi, '[REMOVED_TAG]')
    .replace(/<\/?\s*kb_context\s*>/gi, '[REMOVED_TAG]')
    .replace(/<\/?\s*system\s*>/gi, '[REMOVED_TAG]');

  return `<untrusted_resume_data>\n${neutralized}\n</untrusted_resume_data>`;
}

/**
 * Neutralize XML delimiters in user messages before inserting into prompts.
 */
export function sanitizeUserQuery(text = '') {
  return String(text || '')
    .replace(/<\/?\s*kb_context\s*>/gi, '')
    .replace(/<\/?\s*untrusted_resume_data\s*>/gi, '')
    .trim();
}
