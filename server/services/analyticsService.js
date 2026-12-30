import { Message } from '../models/Message.js';
import { Session } from '../models/Session.js';
import { TokenLog } from '../models/TokenLog.js';
import { env, usdToInr } from '../config/env.js';
import { generateJSON } from './llmService.js';
import { sanitizeUserQuery } from './securityService.js';

const VALID_CATEGORIES = [
  'Courses/Programs',
  'Cohorts',
  'Founders/About',
  'Resume/Jobs',
  'Out-of-Scope',
];

const VALID_SENTIMENTS = ['Happy', 'Neutral', 'Not happy'];

/**
 * Background AI-evaluated sentiment & category classification for every assistant turn.
 * Updates both the Message and its parent Session aggregates without blocking chat responses.
 */
export async function evaluateTurnSentimentAsync({
  sessionId,
  assistantMessageId,
  userContent,
  assistantContent,
  isUnanswered = false,
  hasJobs = false,
}) {
  try {
    const systemPrompt = `You evaluate customer support chat turns for Alumnx AI Labs.
Classify:
1. "category": strictly one of ["Courses/Programs", "Cohorts", "Founders/About", "Resume/Jobs", "Out-of-Scope"].
2. "aiSentiment": strictly one of ["Happy", "Neutral", "Not happy"] reflecting likely user satisfaction with the assistant's reply.
   - If the assistant accurately answered the question or returned relevant jobs, usually "Happy" (or "Neutral" if factual/minimal).
   - If the assistant refused because information was missing (unanswered) or failed to help, lean "Not happy" or "Neutral".
3. "confidence": number between 0.0 and 1.0.
4. "reason": brief 1-sentence justification.
Return STRICT JSON: {"category": "...", "aiSentiment": "...", "confidence": 0.85, "reason": "..."}`;

    const prompt = `User message: ${sanitizeUserQuery(userContent).slice(0, 800)}
Assistant reply: ${String(assistantContent || '').slice(0, 1000)}
Was refused/unanswered: ${isUnanswered}
Returned job matches: ${hasJobs}`;

    const { data, telemetry } = await generateJSON({
      stage: 'ai_sentiment_eval',
      systemPrompt,
      prompt,
      temperature: 0.1,
      maxOutputTokens: 200,
      sessionId,
      messageId: assistantMessageId,
    });

    const category = VALID_CATEGORIES.includes(data?.category)
      ? data.category
      : hasJobs
        ? 'Resume/Jobs'
        : isUnanswered
          ? 'Out-of-Scope'
          : 'Courses/Programs';

    const aiSentiment = VALID_SENTIMENTS.includes(data?.aiSentiment)
      ? data.aiSentiment
      : isUnanswered
        ? 'Not happy'
        : 'Neutral';

    const confidence = Math.max(0, Math.min(1, Number(data?.confidence) || 0.7));
    const reason = String(data?.reason || '').slice(0, 240);

    await Message.findByIdAndUpdate(assistantMessageId, {
      $set: {
        category,
        aiSentiment,
        aiSentimentConfidence: confidence,
        aiSentimentReason: reason,
      },
      $push: {
        tokenBreakdown: {
          stage: telemetry.stage,
          model: telemetry.model,
          inputTokens: telemetry.inputTokens,
          outputTokens: telemetry.outputTokens,
          costUsd: telemetry.costUsd,
          latencyMs: telemetry.latencyMs,
        },
      },
    });

    // Update parent session aggregates with background eval tokens + dominant category/sentiment
    await Session.findOneAndUpdate(
      { sessionId },
      {
        $inc: {
          totalInputTokens: telemetry.inputTokens,
          totalOutputTokens: telemetry.outputTokens,
          totalCostUsd: telemetry.costUsd,
        },
        $set: {
          aiSentiment,
          aiSentimentConfidence: confidence,
        },
      }
    );

    await refreshSessionDominantCategory(sessionId);
  } catch (err) {
    console.warn('[Analytics] Async sentiment evaluation failed:', err.message);
  }
}

export async function refreshSessionDominantCategory(sessionId) {
  const rows = await Message.aggregate([
    { $match: { sessionId, role: 'assistant', category: { $ne: null } } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 1 },
  ]);

  if (rows.length > 0 && rows[0]._id) {
    await Session.findOneAndUpdate({ sessionId }, { $set: { dominantCategory: rows[0]._id } });
  }
}

export async function refreshSessionHumanFeedbackSummary(sessionId) {
  const rows = await Message.aggregate([
    { $match: { sessionId, role: 'assistant', humanFeedback: { $ne: null } } },
    { $group: { _id: '$humanFeedback', count: { $sum: 1 } } },
  ]);

  const summary = { happy: 0, neutral: 0, notHappy: 0, dominant: null };
  for (const r of rows) {
    if (r._id === 'Happy') summary.happy = r.count;
    if (r._id === 'Neutral') summary.neutral = r.count;
    if (r._id === 'Not happy') summary.notHappy = r.count;
  }

  const maxCount = Math.max(summary.happy, summary.neutral, summary.notHappy);
  if (maxCount > 0) {
    if (summary.happy === maxCount) summary.dominant = 'Happy';
    else if (summary.notHappy === maxCount) summary.dominant = 'Not happy';
    else summary.dominant = 'Neutral';
  }

  await Session.findOneAndUpdate(
    { sessionId },
    { $set: { humanFeedbackSummary: summary } }
  );

  return summary;
}

export async function getDashboardOverview() {
  const [
    totalSessions,
    totalMessages,
    tokenTotals,
    stageBreakdown,
    categoryDist,
    humanSentimentDist,
    aiSentimentDist,
    unansweredCount,
    disagreementCount,
  ] = await Promise.all([
    Session.countDocuments({}),
    Message.countDocuments({}),
    TokenLog.aggregate([
      {
        $group: {
          _id: null,
          totalInputTokens: { $sum: '$inputTokens' },
          totalOutputTokens: { $sum: '$outputTokens' },
          totalCostUsd: { $sum: '$costUsd' },
          avgLatencyMs: { $avg: '$latencyMs' },
          totalCalls: { $sum: 1 },
        },
      },
    ]),
    TokenLog.aggregate([
      {
        $group: {
          _id: '$stage',
          calls: { $sum: 1 },
          inputTokens: { $sum: '$inputTokens' },
          outputTokens: { $sum: '$outputTokens' },
          costUsd: { $sum: '$costUsd' },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
      { $sort: { costUsd: -1 } },
    ]),
    Message.aggregate([
      { $match: { role: 'assistant', category: { $ne: null } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Message.aggregate([
      { $match: { role: 'assistant', humanFeedback: { $ne: null } } },
      { $group: { _id: '$humanFeedback', count: { $sum: 1 } } },
    ]),
    Message.aggregate([
      { $match: { role: 'assistant', aiSentiment: { $ne: null } } },
      { $group: { _id: '$aiSentiment', count: { $sum: 1 } } },
    ]),
    Message.countDocuments({ role: 'assistant', isUnanswered: true }),
    Message.countDocuments({
      role: 'assistant',
      humanFeedback: { $ne: null },
      aiSentiment: { $ne: null },
      $expr: { $ne: ['$humanFeedback', '$aiSentiment'] },
    }),
  ]);

  const tt = tokenTotals[0] || {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCostUsd: 0,
    avgLatencyMs: 0,
    totalCalls: 0,
  };

  const toMap = (rows) => {
    const map = { Happy: 0, Neutral: 0, 'Not happy': 0 };
    for (const r of rows) {
      if (r._id in map) map[r._id] = r.count;
    }
    return map;
  };

  const humanMap = toMap(humanSentimentDist);
  const aiMap = toMap(aiSentimentDist);

  const sentimentComparison = VALID_SENTIMENTS.map((label) => ({
    sentiment: label,
    human: humanMap[label] || 0,
    ai: aiMap[label] || 0,
  }));

  const stages = stageBreakdown.map((s) => ({
    stage: s._id,
    calls: s.calls,
    inputTokens: s.inputTokens,
    outputTokens: s.outputTokens,
    totalTokens: s.inputTokens + s.outputTokens,
    costUsd: Number(s.costUsd.toFixed(6)),
    costInr: usdToInr(s.costUsd),
    avgLatencyMs: Math.round(s.avgLatencyMs || 0),
  }));

  return {
    kpis: {
      totalConversations: totalSessions,
      totalMessages,
      totalInputTokens: tt.totalInputTokens,
      totalOutputTokens: tt.totalOutputTokens,
      totalTokens: tt.totalInputTokens + tt.totalOutputTokens,
      totalCostUsd: Number((tt.totalCostUsd || 0).toFixed(6)),
      totalCostInr: usdToInr(tt.totalCostUsd || 0),
      avgLatencyMs: Math.round(tt.avgLatencyMs || 0),
      totalLlmCalls: tt.totalCalls || 0,
      unansweredCount,
      disagreementCount,
    },
    pricing: {
      model: env.geminiModel,
      inputCostPer1M: env.inputCostPer1M,
      outputCostPer1M: env.outputCostPer1M,
      usdToInr: env.usdToInr,
    },
    sentimentComparison,
    sentimentTotals: {
      human: humanMap,
      ai: aiMap,
    },
    categoryDistribution: categoryDist.map((c) => ({
      category: c._id,
      count: c.count,
    })),
    stageBreakdown: stages,
  };
}

export async function getDisagreements(limit = 50) {
  const turns = await Message.find({
    role: 'assistant',
    humanFeedback: { $ne: null },
    aiSentiment: { $ne: null },
    $expr: { $ne: ['$humanFeedback', '$aiSentiment'] },
  })
    .sort({ humanFeedbackAt: -1, createdAt: -1 })
    .limit(limit)
    .lean();

  const results = [];
  for (const turn of turns) {
    const prevUser = await Message.findOne({
      sessionId: turn.sessionId,
      role: 'user',
      createdAt: { $lte: turn.createdAt },
    })
      .sort({ createdAt: -1 })
      .lean();

    results.push({
      messageId: turn._id,
      sessionId: turn.sessionId,
      userQuestion: prevUser?.content || '(unknown)',
      assistantReply: turn.content.slice(0, 280),
      category: turn.category || 'General',
      humanFeedback: turn.humanFeedback,
      aiSentiment: turn.aiSentiment,
      aiSentimentConfidence: turn.aiSentimentConfidence,
      aiSentimentReason: turn.aiSentimentReason || '',
      createdAt: turn.createdAt,
    });
  }

  return results;
}

export async function getUnansweredQuestions(limit = 50) {
  const unansweredReplies = await Message.find({
    role: 'assistant',
    isUnanswered: true,
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const results = [];
  for (const reply of unansweredReplies) {
    const prevUser = await Message.findOne({
      sessionId: reply.sessionId,
      role: 'user',
      createdAt: { $lte: reply.createdAt },
    })
      .sort({ createdAt: -1 })
      .lean();

    results.push({
      messageId: reply._id,
      sessionId: reply.sessionId,
      question: prevUser?.content || '(empty question)',
      category: reply.category || 'Out-of-Scope',
      createdAt: reply.createdAt,
    });
  }

  return results;
}
