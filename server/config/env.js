import dotenv from 'dotenv';

dotenv.config();

const parseNumber = (val, fallback) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

export const env = {
  port: parseNumber(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  redisUrl: process.env.REDIS_URL || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiBaseUrl: (process.env.GEMINI_BASE_URL || '').trim().replace(/\/+$/, ''),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  llmProvider: (process.env.LLM_PROVIDER || 'auto').toLowerCase(),
  alumnxMcpUrl: (process.env.ALUMNX_MCP_URL || '').trim(),
  ragSimilarityThreshold: parseNumber(process.env.RAG_SIMILARITY_THRESHOLD, 0.65),
  ragTopK: parseNumber(process.env.RAG_TOP_K, 8),
  inputCostPer1M: parseNumber(process.env.INPUT_COST_PER_1M, 0.25),
  outputCostPer1M: parseNumber(process.env.OUTPUT_COST_PER_1M, 1.50),
  usdToInr: parseNumber(process.env.USD_TO_INR, 93.73),
};

export function calculateCostUsd(inputTokens = 0, outputTokens = 0) {
  const inputCost = (Math.max(0, inputTokens) / 1_000_000) * env.inputCostPer1M;
  const outputCost = (Math.max(0, outputTokens) / 1_000_000) * env.outputCostPer1M;
  return Number((inputCost + outputCost).toFixed(8));
}

export function usdToInr(usd = 0) {
  return Number((Math.max(0, usd) * env.usdToInr).toFixed(4));
}

export function resolveLlmProvider() {
  if (env.llmProvider === 'gemini' || env.llmProvider === 'openai') {
    return env.llmProvider;
  }
  // Auto-detect: Alumnx Gemini proxy uses the native Google @google/genai SDK with httpOptions.baseUrl
  if (env.geminiBaseUrl) {
    const isOpenAIProxy =
      env.geminiBaseUrl.includes('/openai') ||
      env.geminiBaseUrl.includes('api.openai.com') ||
      env.geminiBaseUrl.includes('openrouter.ai');
    return isOpenAIProxy ? 'openai' : 'gemini';
  }
  if (env.geminiApiKey.startsWith('sk-')) {
    return 'openai';
  }
  return 'gemini';
}
