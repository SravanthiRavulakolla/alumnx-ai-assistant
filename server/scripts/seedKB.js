import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { KBChunk } from '../models/KBChunk.js';
import { chunkKnowledgeBase, invalidateKBCache } from '../services/ragService.js';
import { embedBatch } from '../services/llmService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KB_PATH = path.resolve(__dirname, '../data/knowledge_base.txt');

async function seedKB() {
  console.log('────────────────────────────────────────────────────────');
  console.log('  Alumnx AI Labs — Heading-Aware KB Seeder');
  console.log('────────────────────────────────────────────────────────');

  const rawText = await fs.readFile(KB_PATH, 'utf-8');

  if (!rawText || rawText.trim().length < 100) {
    throw new Error(`Knowledge base file at ${KB_PATH} is empty or too short.`);
  }

  if (rawText.includes('[PASTE THE "ABOUT ALUMNX AI LABS" SECTION')) {
    console.warn(
      '⚠ WARNING: knowledge_base.txt still contains placeholder text.\n' +
        '  Paste the official Alumnx AI Labs Google Doc text before running final evaluation.'
    );
    process.exit(1);
  }

  // Strip top comment banner lines starting with "# ===" if present
  const cleanedText = rawText
    .split('\n')
    .filter((line) => !/^#\s*(?:===|PASTE|Keep the|400–500|After replacing|npm run|  )/.test(line))
    .join('\n')
    .trim();

  console.log(`[1/4] Chunking document (${cleanedText.length.toLocaleString()} chars)...`);
  const chunks = chunkKnowledgeBase(cleanedText, {
    sourceDoc: 'knowledge_base.txt',
    targetTokens: 450,
    overlapTokens: 70,
  });

  if (chunks.length === 0) {
    throw new Error('No chunks generated from knowledge_base.txt.');
  }

  const sectionCounts = chunks.reduce((acc, c) => {
    acc[c.section] = (acc[c.section] || 0) + 1;
    return acc;
  }, {});
  console.log(`[2/4] Generated ${chunks.length} semantic chunks across sections:`, sectionCounts);

  console.log(`[3/4] Embedding chunks with model "${env.geminiEmbeddingModel}"...`);
  const textsToEmbed = chunks.map(
    (c) => `Section: ${c.section}\nTitle: ${c.title}\n\n${c.text}`
  );
  const embeddings = await embedBatch(textsToEmbed, {
    batchSize: 50,
    model: env.geminiEmbeddingModel,
  });

  const docs = chunks.map((chunk, i) => ({
    ...chunk,
    embedding: embeddings[i],
  }));

  console.log('[4/4] Replacing KBChunk collection in MongoDB Atlas...');
  await connectDB();
  await KBChunk.deleteMany({ sourceDoc: 'knowledge_base.txt' });
  await KBChunk.insertMany(docs);
  invalidateKBCache();

  const dim = docs[0]?.embedding?.length || 0;
  console.log(`✅ Seeded ${docs.length} KBChunks (embedding dim: ${dim}) into MongoDB Atlas.`);
}

seedKB()
  .catch((err) => {
    console.error('❌ KB seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
