import { KBChunk } from '../models/KBChunk.js';
import { env } from '../config/env.js';
import {
  embedText,
  estimateTokens,
  generateText,
  SYSTEM_PROMPT_CHAT,
  REFUSAL_MESSAGE,
} from './llmService.js';
import { sanitizeUserQuery } from './securityService.js';

const MAJOR_HEADINGS = [
  'About',
  'Founders',
  'Courses & Programs',
  'Cohorts',
  'Success Stories',
  'Policies',
];

let cachedChunks = null;
let cacheLoadedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

export function invalidateKBCache() {
  cachedChunks = null;
  cacheLoadedAt = 0;
}

function normalizeSectionHeader(line) {
  const isMarkdownHeading = /^#{1,4}\s+\S/.test(line);
  const rawHeading = line.replace(/^#{1,4}\s*/, '').trim();
  const cleaned = rawHeading
    .replace(/^\d+(?:\.\d+)*[\.\)]?\s*/, '')
    .replace(/[:\-–—]+$/, '')
    .trim();

  if (!cleaned) return null;

  // Match canonical Alumnx sections only on heading-like lines (markdown # or short standalone titles)
  const isHeadingCandidate =
    isMarkdownHeading ||
    (/^\d+(?:\.\d+)*[\.\)]\s+/.test(line) && cleaned.length < 75) ||
    (cleaned.length < 65 && !cleaned.endsWith('.'));

  if (isHeadingCandidate) {
    if (/^(about\s+vijender|vijender\b|founder)/i.test(cleaned)) {
      return { section: 'Founders', title: rawHeading };
    }
    if (/^(about\b|company\s*&\s*program)/i.test(cleaned)) {
      return { section: 'About', title: rawHeading };
    }
    if (/^(our\s+programs?|courses?|ai\s+fde\s+accelerator|personalised\s+ai\s+mentorship|how\s+we\s+are\s+different)/i.test(cleaned)) {
      return { section: 'Courses & Programs', title: rawHeading };
    }
    if (/^(upcoming\s+cohorts?|cohorts?|fde\s+talent\s+hunt)/i.test(cleaned)) {
      return { section: 'Cohorts', title: rawHeading };
    }
    if (/^(ai\s+and\s+ml\s+career\s+advice|know\s+the\s+roles|what\s+is\s+an\s+fde|a\s+practical\s+roadmap|projects\s+that\s+get|learning\s+while\s+working|interview\s+preparation|common\s+mistakes|advice\s+by\s+career)/i.test(cleaned)) {
      return { section: 'Career Advice', title: rawHeading };
    }
    if (/^(projects?\s+and\s+success|success\s+stories|whatsapp\s+agent\s+for|research\s+q&a|algorithmic\s+trading|capacitor\s+label|autonomous\s+solar)/i.test(cleaned)) {
      return { section: 'Success Stories', title: rawHeading };
    }
    if (/^polic/i.test(cleaned)) {
      return { section: 'Policies', title: rawHeading };
    }
  }

  // Also treat explicit markdown headings (# Heading / ## Heading) or short ALL-CAPS headings as section boundaries
  if (isMarkdownHeading) {
    return { section: cleaned, title: rawHeading };
  }
  if (/^[A-Z][A-Z\s&/\-]{3,45}$/.test(cleaned) && !cleaned.endsWith('.')) {
    const titleCase = cleaned
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return { section: titleCase, title: titleCase };
  }

  return null;
}

/**
 * Splits a long section into overlapping windows of targetTokens (400–500 tokens)
 * with overlapTokens (60–80 tokens), respecting sentence/paragraph boundaries.
 */
function splitWithOverlap(text, { targetTokens = 450, overlapTokens = 70 } = {}) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Break paragraphs into smaller units (sentences) if a single paragraph exceeds target
  const units = [];
  for (const para of paragraphs) {
    if (estimateTokens(para) <= targetTokens) {
      units.push(para);
    } else {
      // Split safely on sentence endings or line breaks without EVER dropping trailing text
      const sentences = para.match(/[^.!?\n]+(?:[.!?]+|\n|$)/g) || [para];
      for (const s of sentences) {
        const clean = s.trim();
        if (clean) units.push(clean);
      }
    }
  }

  const chunks = [];
  let currentUnits = [];
  let currentTokens = 0;

  for (const unit of units) {
    const unitTokens = estimateTokens(unit);

    if (currentUnits.length > 0 && currentTokens + unitTokens > targetTokens) {
      chunks.push(currentUnits.join('\n\n'));

      // Build overlap tail from the end of currentUnits up to overlapTokens
      const overlap = [];
      let overlapSum = 0;
      for (let i = currentUnits.length - 1; i >= 0; i -= 1) {
        const t = estimateTokens(currentUnits[i]);
        if (overlapSum + t > overlapTokens && overlap.length > 0) break;
        overlap.unshift(currentUnits[i]);
        overlapSum += t;
        if (overlapSum >= overlapTokens) break;
      }

      currentUnits = [...overlap, unit];
      currentTokens = overlapSum + unitTokens;
    } else {
      currentUnits.push(unit);
      currentTokens += unitTokens;
    }
  }

  if (currentUnits.length > 0) {
    const finalChunk = currentUnits.join('\n\n').trim();
    if (finalChunk) chunks.push(finalChunk);
  }

  return chunks;
}

/**
 * Heading-Aware Semantic Chunking:
 * 1. Splits document by major headings (About, Founders, Courses & Programs, Cohorts, Success Stories, Policies).
 * 2. Splits long sections into 400–500 token chunks with 60–80 token overlap.
 */
export function chunkKnowledgeBase(rawText, { sourceDoc = 'knowledge_base.txt', targetTokens = 450, overlapTokens = 70 } = {}) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];

  let current = {
    section: 'General',
    title: 'Overview',
    lines: [],
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      current.lines.push('');
      continue;
    }

    const heading = normalizeSectionHeader(trimmed);
    if (heading && current.lines.join('').trim().length > 0) {
      sections.push({
        section: current.section,
        title: current.title,
        text: current.lines.join('\n').trim(),
      });
      current = {
        section: heading.section,
        title: heading.title,
        lines: [],
      };
      continue;
    }

    if (heading && current.lines.join('').trim().length === 0) {
      current.section = heading.section;
      current.title = heading.title;
      continue;
    }

    current.lines.push(rawLine);
  }

  if (current.lines.join('').trim().length > 0) {
    sections.push({
      section: current.section,
      title: current.title,
      text: current.lines.join('\n').trim(),
    });
  }

  const output = [];
  for (const sec of sections) {
    const totalTokens = estimateTokens(sec.text);
    if (totalTokens <= targetTokens + 50) {
      output.push({
        section: sec.section,
        title: sec.title,
        sourceDoc,
        chunkIndex: 0,
        text: sec.text,
        tokenCount: totalTokens,
      });
    } else {
      const subChunks = splitWithOverlap(sec.text, { targetTokens, overlapTokens });
      subChunks.forEach((chunkText, idx) => {
        output.push({
          section: sec.section,
          title: subChunks.length > 1 ? `${sec.title} (Part ${idx + 1})` : sec.title,
          sourceDoc,
          chunkIndex: idx,
          text: chunkText,
          tokenCount: estimateTokens(chunkText),
        });
      });
    }
  }

  return output;
}

export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

async function loadChunksFromDB() {
  const now = Date.now();
  if (cachedChunks && now - cacheLoadedAt < CACHE_TTL_MS) {
    return cachedChunks;
  }
  const chunks = await KBChunk.find({}).lean();
  cachedChunks = chunks;
  cacheLoadedAt = now;
  return chunks;
}

export async function retrieveRelevantChunks(query, { topK = env.ragTopK, minScore = env.ragSimilarityThreshold } = {}) {
  const allChunks = await loadChunksFromDB();
  if (!allChunks || allChunks.length === 0) {
    return {
      chunks: [],
      topScore: 0,
      kbEmpty: true,
    };
  }

  const queryEmbedding = await embedText(query);

  const scored = allChunks
    .map((chunk) => ({
      section: chunk.section,
      title: chunk.title,
      sourceDoc: chunk.sourceDoc,
      text: chunk.text,
      score: Number(cosineSimilarity(queryEmbedding, chunk.embedding).toFixed(4)),
    }))
    .sort((a, b) => b.score - a.score);

  const topScore = scored[0]?.score || 0;
  const relevant = scored.filter((c) => c.score >= minScore).slice(0, topK);

  return {
    chunks: relevant,
    candidates: scored.slice(0, topK),
    topScore,
    kbEmpty: false,
  };
}

/**
 * Full grounded RAG Q&A flow with strict threshold refusal and inline citations.
 */
export async function answerWithRAG({
  query,
  history = [],
  sessionId = 'system',
  messageId = null,
  threshold = env.ragSimilarityThreshold,
}) {
  const cleanQuery = sanitizeUserQuery(query);
  const retrieval = await retrieveRelevantChunks(cleanQuery, { minScore: threshold });

  if (retrieval.kbEmpty) {
    return {
      answer: `${REFUSAL_MESSAGE}\n\n_(Note: The Knowledge Base has not been seeded yet. Run \`npm run seed:kb\` after pasting the Alumnx Knowledge Base into \`server/data/knowledge_base.txt\`.)_`,
      citations: [],
      isUnanswered: true,
      topScore: 0,
      telemetry: null,
    };
  }

  // Strict retrieval-score threshold refusal (saves tokens & prevents hallucination)
  if (retrieval.chunks.length === 0 || retrieval.topScore < threshold) {
    return {
      answer: REFUSAL_MESSAGE,
      citations: [],
      isUnanswered: true,
      topScore: retrieval.topScore,
      telemetry: null,
    };
  }

  const contextXml = retrieval.chunks
    .map(
      (c, i) =>
        `<chunk index="${i + 1}" section="${c.section}" title="${c.title}" score="${c.score}">\n${c.text}\n</chunk>`
    )
    .join('\n\n');

  const recentHistory = history
    .slice(-6)
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: sanitizeUserQuery(m.content || '').slice(0, 600),
    }));

  const userPrompt = `<kb_context>
${contextXml}
</kb_context>

User Question: ${cleanQuery}

Instructions: Answer using ONLY the facts inside <kb_context>. Cite source titles inline like [Section — Title]. If the context does not contain the answer, reply EXACTLY with: "${REFUSAL_MESSAGE}"`;

  const messages = [...recentHistory, { role: 'user', content: userPrompt }];

  const { text, telemetry } = await generateText({
    stage: 'kb_rag_answer',
    systemPrompt: SYSTEM_PROMPT_CHAT,
    messages,
    temperature: 0.1,
    maxOutputTokens: 700,
    sessionId,
    messageId,
  });

  const finalAnswer = (text || '').trim() || REFUSAL_MESSAGE;
  const normalizedLower = finalAnswer.toLowerCase();
  const isRefusal =
    normalizedLower.includes("i don't have that information in the alumnx ai labs knowledge base") ||
    normalizedLower.includes("don't have that information in the knowledge base") ||
    /^i\s+(?:cannot|can't)\s+(?:answer|find)\b.*knowledge base/.test(normalizedLower);

  const citations = isRefusal
    ? []
    : retrieval.chunks.map((c) => ({
        section: c.section,
        title: c.title,
        score: c.score,
      }));

  return {
    answer: finalAnswer,
    citations,
    isUnanswered: isRefusal,
    topScore: retrieval.topScore,
    telemetry,
  };
}
