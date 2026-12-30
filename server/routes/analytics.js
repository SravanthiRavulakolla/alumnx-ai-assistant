import { Router } from 'express';
import { Session } from '../models/Session.js';
import { Message } from '../models/Message.js';
import { TokenLog } from '../models/TokenLog.js';
import {
  getDashboardOverview,
  getDisagreements,
  getUnansweredQuestions,
} from '../services/analyticsService.js';
import { usdToInr } from '../config/env.js';

const router = Router();

// GET /api/analytics/overview
router.get('/overview', async (_req, res, next) => {
  try {
    const overview = await getDashboardOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/disagreements
router.get('/disagreements', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const disagreements = await getDisagreements(limit);
    res.json({ disagreements });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/unanswered
router.get('/unanswered', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const unanswered = await getUnansweredQuestions(limit);
    res.json({ unanswered });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/sessions — paginated conversation drill-down table
router.get('/sessions', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const search = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();

    const filter = {};
    if (search) {
      const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { sessionId: { $regex: safe, $options: 'i' } },
        { title: { $regex: safe, $options: 'i' } },
      ];
    }
    if (category && category !== 'All') {
      filter.dominantCategory = category;
    }

    const sessions = await Session.find(filter)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean();

    const enriched = sessions.map((s) => ({
      ...s,
      totalTokens: (s.totalInputTokens || 0) + (s.totalOutputTokens || 0),
      totalCostInr: usdToInr(s.totalCostUsd || 0),
    }));

    res.json({ sessions: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/sessions/:sessionId — full inspect drawer details
router.get('/sessions/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const session = await Session.findOne({ sessionId }).lean();
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const [messages, tokenLogs] = await Promise.all([
      Message.find({ sessionId }).sort({ createdAt: 1 }).lean(),
      TokenLog.find({ sessionId }).sort({ timestamp: 1 }).lean(),
    ]);

    res.json({
      session: {
        ...session,
        totalTokens: (session.totalInputTokens || 0) + (session.totalOutputTokens || 0),
        totalCostInr: usdToInr(session.totalCostUsd || 0),
      },
      messages,
      tokenLogs,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
