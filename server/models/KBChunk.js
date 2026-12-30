import mongoose from 'mongoose';

const kbChunkSchema = new mongoose.Schema(
  {
    section: { type: String, required: true, index: true },
    title: { type: String, required: true },
    sourceDoc: { type: String, required: true, default: 'knowledge_base.txt' },
    chunkIndex: { type: Number, default: 0 },
    text: { type: String, required: true },
    embedding: { type: [Number], required: true },
    tokenCount: { type: Number, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

kbChunkSchema.index({ sourceDoc: 1, section: 1, chunkIndex: 1 });

export const KBChunk = mongoose.model('KBChunk', kbChunkSchema);
