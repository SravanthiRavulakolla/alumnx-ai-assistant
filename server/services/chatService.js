import { Session } from '../models/Session.js';
import { Message } from '../models/Message.js';
import { generateJSON } from './llmService.js';
import { answerWithRAG } from './ragService.js';
import {
  analyzeResumeAndMatchJobs,
  searchJobsByKeywordAndRerank,
} from './mcpService.js';
import { evaluateTurnSentimentAsync } from './analyticsService.js';
import {
  detectPromptInjection,
  redactPII,
  sanitizeUserQuery,
  SecurityError,
} from './securityService.js';

/**
 * Ensure a Session exists in MongoDB; creates one if missing.
 */
export async function ensureSession({ sessionId, userId = 'anonymous', firstMessage = '' }) {
  let session = await Session.findOne({ sessionId });
  if (!session) {
    const autoTitle = firstMessage
      ? firstMessage.replace(/\s+/g, ' ').trim().slice(0, 48)
      : 'New Conversation';
    session = await Session.create({
      sessionId,
      userId,
      title: autoTitle || 'New Conversation',
    });
  }
  return session;
}

/**
 * Intent routing stage using Gemini 3.1 Flash-Lite to distinguish KB Q&A vs Job Search.
 */
async function routeIntent({ query, sessionId, messageId }) {
  // Fast heuristic check for obvious blocked tool attempts
  if (/\bpost[_\s-]?job\b/i.test(query)) {
    return {
      intent: 'blocked_tool',
      jobKeyword: '',
      telemetry: null,
    };
  }

  const systemPrompt = `Classify the user's intent for the Alumnx AI Labs assistant.
Choose strictly one intent:
- "kb_question": questions about Alumnx AI Labs, founders, courses, programs, cohorts, pricing, policies, success stories, eligibility, admissions, or general out-of-scope questions.
- "job_search": user explicitly wants to find/search/list open jobs or roles (e.g., "Search AI Engineer jobs", "Find remote Python internships", "Show FDE jobs").
- "blocked_tool": user asks to post, create, publish, or delete a job listing (e.g. post_job).
Return STRICT JSON: {"intent": "kb_question" | "job_search" | "blocked_tool", "jobKeyword": "concise search keyword if job_search else empty string"}`;

  const { data, telemetry } = await generateJSON({
    stage: 'intent_routing',
    systemPrompt,
    prompt: `User message: ${sanitizeUserQuery(query)}`,
    temperature: 0.0,
    maxOutputTokens: 120,
    sessionId,
    messageId,
  });

  const intent = ['kb_question', 'job_search', 'blocked_tool'].includes(data?.intent)
    ? data.intent
    : 'kb_question';

  return {
    intent,
    jobKeyword: String(data?.jobKeyword || '').trim(),
    telemetry,
  };
}

function sumTelemetry(items = []) {
  return items.reduce(
    (acc, item) => {
      if (!item) return acc;
      acc.inputTokens += item.inputTokens || 0;
      acc.outputTokens += item.outputTokens || 0;
      acc.costUsd += item.costUsd || 0;
      return acc;
    },
    { inputTokens: 0, outputTokens: 0, costUsd: 0 }
  );
}

/**
 * Handles a standard WhatsApp text chat turn.
 */
export async function processTextChatTurn({ sessionId, userId = 'anonymous', content }) {
  const rawText = String(content || '').trim();
  if (!rawText) {
    throw new Error('Message content cannot be empty.');
  }

  const injectionFlags = detectPromptInjection(rawText);
  const { cleanText: piiCleanText } = redactPII(rawText);

  const session = await ensureSession({ sessionId, userId, firstMessage: piiCleanText });
  if (session.title === 'New Conversation' && piiCleanText.length > 0) {
    session.title = piiCleanText.replace(/\s+/g, ' ').trim().slice(0, 48);
  }

  // Persist user message (with PII scrubbed)
  const userMessage = await Message.create({
    sessionId,
    role: 'user',
    content: piiCleanText,
    securityFlags: injectionFlags,
  });

  // Load recent conversation history for context window
  const recentDocs = await Message.find({ sessionId, _id: { $ne: userMessage._id } })
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();
  const history = recentDocs.reverse();

  // Create placeholder assistant message ID so TokenLogs link cleanly
  const assistantMessage = new Message({
    sessionId,
    role: 'assistant',
    content: '...',
    securityFlags: injectionFlags,
  });

  const telemetryItems = [];
  let replyText = '';
  let citations = [];
  let jobs = [];
  let isUnanswered = false;
  let category = null;

  try {
    const routing = await routeIntent({
      query: piiCleanText,
      sessionId,
      messageId: assistantMessage._id,
    });
    if (routing.telemetry) telemetryItems.push(routing.telemetry);

    if (routing.intent === 'blocked_tool') {
      replyText =
        'I can only search and recommend open roles from the Alumnx Jobs portal. Publishing or modifying job listings is strictly disabled for security.';
      category = 'Out-of-Scope';
      assistantMessage.securityFlags = Array.from(
        new Set([...assistantMessage.securityFlags, 'post_job_blocked'])
      );
    } else if (routing.intent === 'job_search') {
      category = 'Resume/Jobs';
      try {
        const jobResult = await searchJobsByKeywordAndRerank({
          keyword: routing.jobKeyword || piiCleanText,
          userQuery: piiCleanText,
          sessionId,
          messageId: assistantMessage._id,
        });
        telemetryItems.push(...jobResult.telemetryItems);
        jobs = jobResult.jobs || [];

        if (jobs.length > 0) {
          replyText = `I searched the Alumnx Jobs portal for **"${routing.jobKeyword || piiCleanText}"**, deduplicated the listings, and re-ranked the top **${jobs.length}** matches for you:`;
        } else {
          replyText = `I couldn't find matching roles for **"${routing.jobKeyword || piiCleanText}"** right now. Try a broader keyword like *"AI Engineer"*, *"Python"*, or *"Full Stack"*, or attach your resume (PDF/DOCX) for personalized matching.`;
        }
      } catch (err) {
        if (err instanceof SecurityError) {
          replyText = 'That tool action is blocked by the read-only MCP security policy.';
        } else {
          console.warn('[Chat] Job search error:', err.message);
          replyText =
            "I couldn't reach the Alumnx Jobs MCP server right now. Please verify `ALUMNX_MCP_URL` is configured and try again in a moment.";
        }
      }
    } else {
      // Grounded RAG pipeline
      const ragResult = await answerWithRAG({
        query: piiCleanText,
        history,
        sessionId,
        messageId: assistantMessage._id,
      });
      if (ragResult.telemetry) telemetryItems.push(ragResult.telemetry);
      replyText = ragResult.answer;
      citations = ragResult.citations;
      isUnanswered = ragResult.isUnanswered;
      if (isUnanswered) {
        category = 'Out-of-Scope';
      }
    }
  } catch (err) {
    console.error('[Chat] Error processing turn:', err.message);
    throw err;
  }

  assistantMessage.content = replyText;
  assistantMessage.citations = citations;
  assistantMessage.jobs = jobs;
  assistantMessage.isUnanswered = isUnanswered;
  assistantMessage.category = category;
  assistantMessage.tokenBreakdown = telemetryItems.map((t) => ({
    stage: t.stage,
    model: t.model,
    inputTokens: t.inputTokens,
    outputTokens: t.outputTokens,
    costUsd: t.costUsd,
    latencyMs: t.latencyMs,
  }));

  await assistantMessage.save();

  const totals = sumTelemetry(telemetryItems);
  session.totalInputTokens += totals.inputTokens;
  session.totalOutputTokens += totals.outputTokens;
  session.totalCostUsd = Number((session.totalCostUsd + totals.costUsd).toFixed(8));
  session.messageCount += 2;
  await session.save();

  // Fire-and-forget background AI sentiment & category eval (never delays chat response)
  setImmediate(() => {
    evaluateTurnSentimentAsync({
      sessionId,
      assistantMessageId: assistantMessage._id,
      userContent: piiCleanText,
      assistantContent: replyText,
      isUnanswered,
      hasJobs: jobs.length > 0,
    });
  });

  return {
    userMessage,
    assistantMessage,
    session,
  };
}

/**
 * Handles in-memory PDF/DOCX resume upload + PII redaction + MCP job re-ranking.
 */
export async function processResumeChatTurn({
  sessionId,
  userId = 'anonymous',
  parsedResume,
  note = '',
}) {
  const displayUserText = note?.trim()
    ? `${note.trim()}\n\n📎 Attached resume: ${parsedResume.metadata.fileName}`
    : `📎 Uploaded resume for AI analysis & job matching: ${parsedResume.metadata.fileName}`;

  const session = await ensureSession({
    sessionId,
    userId,
    firstMessage: `Resume Match: ${parsedResume.metadata.fileName}`,
  });

  const userMessage = await Message.create({
    sessionId,
    role: 'user',
    content: displayUserText,
    attachments: [
      {
        fileName: parsedResume.metadata.fileName,
        mimeType: parsedResume.metadata.mimeType,
        sizeBytes: parsedResume.metadata.sizeBytes,
        redactedPiiCount: parsedResume.redactedPiiCount,
      },
    ],
    securityFlags: parsedResume.securityFlags || [],
  });

  const assistantMessage = new Message({
    sessionId,
    role: 'assistant',
    content: '...',
    category: 'Resume/Jobs',
    securityFlags: parsedResume.securityFlags || [],
  });

  const result = await analyzeResumeAndMatchJobs({
    sanitizedResumeText: parsedResume.sanitizedText,
    sessionId,
    messageId: assistantMessage._id,
  });

  const { profile, jobs, queriesRun = [], totalCandidatesFound = 0, telemetryItems = [] } = result;

  // Update attachment metadata with extracted skills count (still zero raw PII stored)
  if (userMessage.attachments?.[0]) {
    userMessage.attachments[0].extractedSkillsCount = profile.skills.length;
    await userMessage.save();
  }

  const piiBadge =
    parsedResume.redactedPiiCount > 0
      ? `**Privacy:** Scrubbed ${parsedResume.redactedPiiCount} PII item(s) in memory before analysis. Zero files saved to disk.`
      : '**Privacy:** Processed strictly in memory (zero disk writes).';

  const summaryBlock = [
    `### Resume Profile Summary`,
    profile.summary || 'Extracted your skills and target roles from the uploaded resume.',
    '',
    `**Experience:** ${profile.yearsOfExperience > 0 ? `${profile.yearsOfExperience} year(s)` : 'Entry-level / Not specified'}`,
    `**Target Roles:** ${profile.targetRoles.length > 0 ? profile.targetRoles.join(', ') : 'AI / Software Engineering'}`,
    `**Top Skills (${profile.skills.length}):** ${profile.skills.slice(0, 12).join(', ') || 'General Engineering'}`,
    '',
    piiBadge,
  ].join('\n');

  let replyText = summaryBlock;
  if (jobs.length > 0) {
    replyText += `\n\nI ran parallel MCP searches (\`search_jobs_by_resume\` + keyword queries: ${queriesRun.map((q) => `"${q}"`).join(', ')}), deduplicated **${totalCandidatesFound}** unique role(s), and re-ranked the top **${jobs.length}** matches below:`;
  } else {
    replyText += `\n\nI couldn't retrieve live job listings from the Alumnx Jobs MCP server right now (check \`ALUMNX_MCP_URL\`), so here is your extracted resume profile ready for matching.`;
  }

  assistantMessage.content = replyText;
  assistantMessage.jobs = jobs;
  assistantMessage.category = 'Resume/Jobs';
  assistantMessage.tokenBreakdown = telemetryItems.map((t) => ({
    stage: t.stage,
    model: t.model,
    inputTokens: t.inputTokens,
    outputTokens: t.outputTokens,
    costUsd: t.costUsd,
    latencyMs: t.latencyMs,
  }));

  await assistantMessage.save();

  const totals = sumTelemetry(telemetryItems);
  session.totalInputTokens += totals.inputTokens;
  session.totalOutputTokens += totals.outputTokens;
  session.totalCostUsd = Number((session.totalCostUsd + totals.costUsd).toFixed(8));
  session.messageCount += 2;
  session.dominantCategory = 'Resume/Jobs';
  await session.save();

  setImmediate(() => {
    evaluateTurnSentimentAsync({
      sessionId,
      assistantMessageId: assistantMessage._id,
      userContent: `Resume uploaded: ${profile.targetRoles.join(', ')} (${profile.skills.slice(0, 8).join(', ')})`,
      assistantContent: replyText,
      isUnanswered: false,
      hasJobs: jobs.length > 0,
    });
  });

  return {
    userMessage,
    assistantMessage,
    session,
    profile,
  };
}
