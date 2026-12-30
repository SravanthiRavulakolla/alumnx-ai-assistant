import { Router } from 'express';
import crypto from 'crypto';
import { Session } from '../models/Session.js';
import { Message } from '../models/Message.js';
import { TokenLog } from '../models/TokenLog.js';

const router = Router();

// GET /api/sessions?userId=...&q=...
router.get('/', async (req, res, next) => {
  try {
    const userId = String(req.query.userId || '').trim();
    const search = String(req.query.q || '').trim();

    const filter = {};
    if (userId) filter.userId = userId;
    if (search) {
      filter.title = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }

    const sessions = await Session.find(filter)
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

// POST /api/sessions — create a new chat session
router.post('/', async (req, res, next) => {
  try {
    const userId = String(req.body?.userId || 'anonymous').trim().slice(0, 100);
    const title = String(req.body?.title || 'New Conversation').trim().slice(0, 120);
    const sessionId = req.body?.sessionId
      ? String(req.body.sessionId).trim().slice(0, 100)
      : `sess_${crypto.randomUUID()}`;

    const existing = await Session.findOne({ sessionId }).lean();
    if (existing) {
      return res.status(200).json({ session: existing });
    }

    const session = await Session.create({
      sessionId,
      userId,
      title,
    });

    res.status(201).json({ session });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions/:sessionId — load session metadata + messages
router.get('/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const session = await Session.findOne({ sessionId }).lean();
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const messages = await Message.find({ sessionId })
      .sort({ createdAt: 1 })
      .lean();

    res.json({ session, messages });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/sessions/:sessionId — remove session, its messages, and token logs
router.delete('/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const deleted = await Session.findOneAndDelete({ sessionId });
    if (!deleted) {
      return res.status(404).json({ error: 'Session not found' });
    }

    await Promise.all([
      Message.deleteMany({ sessionId }),
      TokenLog.deleteMany({ sessionId }),
    ]);

    res.json({ deleted: true, sessionId });
  } catch (err) {
    next(err);
  }
});

export default router;
