import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { Message } from '../models/Message.js';
import { resumeUpload, handleUploadError } from '../middleware/upload.js';
import { parseResumeInMemory } from '../services/resumeService.js';
import { processTextChatTurn, processResumeChatTurn } from '../services/chatService.js';
import { refreshSessionHumanFeedbackSummary } from '../services/analyticsService.js';

const router = Router();
const VALID_FEEDBACK = new Set(['Happy', 'Neutral', 'Not happy']);

// POST /api/chat — grounded RAG text chat & MCP keyword job search
router.post('/chat', async (req, res, next) => {
  try {
    const content = String(req.body?.message || req.body?.content || '').trim();
    const userId = String(req.body?.userId || 'anonymous').trim().slice(0, 100);
    const sessionId = req.body?.sessionId
      ? String(req.body.sessionId).trim().slice(0, 100)
      : `sess_${crypto.randomUUID()}`;

    if (!content) {
      return res.status(400).json({ error: 'Please enter a message.' });
    }
    if (content.length > 4000) {
      return res.status(400).json({ error: 'Message exceeds maximum length of 4,000 characters.' });
    }

    const result = await processTextChatTurn({ sessionId, userId, content });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/chat/resume — in-memory PDF/DOCX parsing + PII redaction + MCP job re-ranking
router.post(
  '/chat/resume',
  resumeUpload.single('resume'),
  handleUploadError,
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please attach a PDF or DOCX resume file (max 5MB).' });
      }

      const userId = String(req.body?.userId || 'anonymous').trim().slice(0, 100);
      const note = String(req.body?.note || '').trim().slice(0, 500);
      const sessionId = req.body?.sessionId
        ? String(req.body.sessionId).trim().slice(0, 100)
        : `sess_${crypto.randomUUID()}`;

      let parsedResume;
      try {
        parsedResume = await parseResumeInMemory(req.file);
      } catch (parseErr) {
        return res.status(400).json({ error: parseErr.message });
      }

      const result = await processResumeChatTurn({
        sessionId,
        userId,
        parsedResume,
        note,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/messages/:id/feedback — persist one-tap Human Provided feedback
router.post('/messages/:id/feedback', async (req, res, next) => {
  try {
    const { id } = req.params;
    const feedback = String(req.body?.feedback || '').trim();

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid message ID.' });
    }
    if (!VALID_FEEDBACK.has(feedback)) {
      return res.status(400).json({
        error: 'Feedback must be one of: "Happy", "Neutral", "Not happy".',
      });
    }

    const updated = await Message.findOneAndUpdate(
      { _id: id, role: 'assistant' },
      {
        $set: {
          humanFeedback: feedback,
          humanFeedbackAt: new Date(),
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Assistant message not found.' });
    }

    const humanFeedbackSummary = await refreshSessionHumanFeedbackSummary(updated.sessionId);

    res.json({
      message: updated,
      humanFeedbackSummary,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
