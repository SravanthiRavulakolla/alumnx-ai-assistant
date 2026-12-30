import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { initRedis, closeRedis, createRateLimiter } from './middleware/rateLimiter.js';
import { closeMcpClient } from './services/mcpService.js';

import healthRoutes from './routes/health.js';
import sessionRoutes from './routes/sessions.js';
import chatRoutes from './routes/chat.js';
import analyticsRoutes from './routes/analytics.js';

const app = express();

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS configuration supporting FRONTEND_URL + comma-separated origins + localhost dev
const allowedOrigins = env.frontendUrl
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(normalized) ||
        (env.nodeEnv !== 'production' && /^http:\/\/localhost:\d+$/.test(normalized))
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

// General & chat-specific rate limiters (Redis-backed if REDIS_URL is set, else in-memory)
const generalLimiter = createRateLimiter({ windowMs: 60_000, max: 120, prefix: 'rl:gen' });
const chatLimiter = createRateLimiter({ windowMs: 60_000, max: 30, prefix: 'rl:chat' });

app.use('/api/health', healthRoutes);
app.use('/api/sessions', generalLimiter, sessionRoutes);
app.use('/api/analytics', generalLimiter, analyticsRoutes);
app.use('/api', chatLimiter, chatRoutes);

// Root info endpoint
app.get('/', (_req, res) => {
  res.json({
    name: 'Alumnx AI Labs — FDE Talent Hunt API',
    status: 'running',
    health: '/api/health',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Centralized error handler (never leaks stack traces in production)
app.use((err, _req, res, _next) => {
  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error('[Server Error]', err);
  }
  res.status(status).json({
    error:
      status >= 500 && env.nodeEnv === 'production'
        ? 'An internal server error occurred. Please try again.'
        : err.message || 'Internal server error',
    ...(err.code ? { code: err.code } : {}),
  });
});

let server;

async function start() {
  try {
    await initRedis();
    await connectDB();
    server = app.listen(env.port, () => {
      console.log(`[Server] Listening on port ${env.port} (${env.nodeEnv})`);
      console.log(`[Server] Model: ${env.geminiModel} | Embeddings: ${env.geminiEmbeddingModel}`);
      console.log(`[Server] RAG threshold: ${env.ragSimilarityThreshold}`);
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`[Server] Received ${signal}, shutting down gracefully...`);
  if (server) {
    server.close(() => {
      console.log('[Server] HTTP server closed');
    });
  }
  await Promise.allSettled([closeMcpClient(), closeRedis(), disconnectDB()]);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();
