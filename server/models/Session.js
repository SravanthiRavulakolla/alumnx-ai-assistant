import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    title: { type: String, default: 'New Conversation', trim: true, maxlength: 120 },
    totalInputTokens: { type: Number, default: 0 },
    totalOutputTokens: { type: Number, default: 0 },
    totalCostUsd: { type: Number, default: 0 },
    messageCount: { type: Number, default: 0 },
    dominantCategory: {
      type: String,
      enum: ['Courses/Programs', 'Cohorts', 'Founders/About', 'Resume/Jobs', 'Out-of-Scope', 'General'],
      default: 'General',
    },
    aiSentiment: {
      type: String,
      enum: ['Happy', 'Neutral', 'Not happy', null],
      default: null,
    },
    aiSentimentConfidence: { type: Number, default: null, min: 0, max: 1 },
    humanFeedbackSummary: {
      happy: { type: Number, default: 0 },
      neutral: { type: Number, default: 0 },
      notHappy: { type: Number, default: 0 },
      dominant: {
        type: String,
        enum: ['Happy', 'Neutral', 'Not happy', null],
        default: null,
      },
    },
  },
  { timestamps: true }
);

sessionSchema.index({ userId: 1, updatedAt: -1 });
sessionSchema.index({ updatedAt: -1 });

export const Session = mongoose.model('Session', sessionSchema);
