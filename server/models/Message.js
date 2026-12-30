import mongoose from 'mongoose';

const citationSchema = new mongoose.Schema(
  {
    section: { type: String, required: true },
    title: { type: String, required: true },
    score: { type: Number, required: true },
  },
  { _id: false }
);

const jobRecommendationSchema = new mongoose.Schema(
  {
    jobId: { type: String, default: '' },
    title: { type: String, required: true },
    company: { type: String, default: 'Unknown Company' },
    location: { type: String, default: '' },
    url: { type: String, default: '' },
    matchScore: { type: Number, min: 0, max: 100, default: 0 },
    matchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    fitReason: { type: String, default: '' },
    sourceTools: { type: [String], default: [] },
  },
  { _id: false }
);

const tokenBreakdownItemSchema = new mongoose.Schema(
  {
    stage: {
      type: String,
      enum: ['intent_routing', 'kb_rag_answer', 'resume_extraction', 'job_reranking', 'ai_sentiment_eval'],
      required: true,
    },
    model: { type: String, required: true },
    inputTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
    costUsd: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
  },
  { _id: false }
);

const attachmentMetadataSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    extractedSkillsCount: { type: Number, default: 0 },
    redactedPiiCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    attachments: { type: [attachmentMetadataSchema], default: [] },
    citations: { type: [citationSchema], default: [] },
    jobs: { type: [jobRecommendationSchema], default: [] },
    humanFeedback: {
      type: String,
      enum: ['Happy', 'Neutral', 'Not happy', null],
      default: null,
    },
    humanFeedbackAt: { type: Date, default: null },
    aiSentiment: {
      type: String,
      enum: ['Happy', 'Neutral', 'Not happy', null],
      default: null,
    },
    aiSentimentConfidence: { type: Number, default: null, min: 0, max: 1 },
    aiSentimentReason: { type: String, default: '' },
    category: {
      type: String,
      enum: ['Courses/Programs', 'Cohorts', 'Founders/About', 'Resume/Jobs', 'Out-of-Scope', 'General', null],
      default: null,
    },
    isUnanswered: { type: Boolean, default: false, index: true },
    securityFlags: { type: [String], default: [] },
    tokenBreakdown: { type: [tokenBreakdownItemSchema], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

messageSchema.index({ sessionId: 1, createdAt: 1 });
messageSchema.index({ role: 1, isUnanswered: 1, createdAt: -1 });
messageSchema.index({ role: 1, category: 1 });

export const Message = mongoose.model('Message', messageSchema);
