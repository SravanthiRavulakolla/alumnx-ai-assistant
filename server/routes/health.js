import { Router } from 'express';
import { getDBStatus } from '../config/db.js';
import { getCacheBackend } from '../middleware/rateLimiter.js';
import { getProviderInfo } from '../services/llmService.js';
import { env } from '../config/env.js';
import { KBChunk } from '../models/KBChunk.js';

const router = Router();

router.get('/', async (_req, res) => {
  const dbStatus = getDBStatus();
  let kbChunkCount = 0;

  if (dbStatus === 'connected') {
    try {
      kbChunkCount = await KBChunk.countDocuments({});
    } catch {
      kbChunkCount = -1;
    }
  }

  const healthy = dbStatus === 'connected';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'alumnx-fde-talent-hunt-api',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database: dbStatus,
    cacheRateLimitBackend: getCacheBackend(),
    kbChunkCount,
    mcpConfigured: Boolean(env.alumnxMcpUrl),
    ragThreshold: env.ragSimilarityThreshold,
    llm: getProviderInfo(),
  });
});

export default router;
