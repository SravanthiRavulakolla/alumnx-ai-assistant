import mongoose from 'mongoose';

const tokenLogSchema = new mongoose.Schema(
  {
    sessionId: { type: String, default: 'system', index: true },
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null, index: true },
    stage: {
      type: String,
      enum: ['intent_routing', 'kb_rag_answer', 'resume_extraction', 'job_reranking', 'ai_sentiment_eval'],
      required: true,
      index: true,
    },
    model: { type: String, required: true },
    inputTokens: { type: Number, required: true, default: 0 },
    outputTokens: { type: Number, required: true, default: 0 },
    costUsd: { type: Number, required: true, default: 0 },
    latencyMs: { type: Number, required: true, default: 0 },
    estimated: { type: Boolean, default: false },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
);

tokenLogSchema.index({ stage: 1, timestamp: -1 });

export const TokenLog = mongoose.model('TokenLog', tokenLogSchema);
