import path from 'path';
import { createRequire } from 'module';
import mammoth from 'mammoth';
import { redactPII, detectPromptInjection } from './securityService.js';

const require = createRequire(import.meta.url);
// Import core parser directly to avoid pdf-parse's test file side-effect in older releases
let pdfParse;
try {
  pdfParse = require('pdf-parse/lib/pdf-parse.js');
} catch {
  pdfParse = require('pdf-parse');
}

const MAX_RESUME_CHARS = 16_000;

/**
 * Parses an uploaded PDF or DOCX buffer strictly in memory.
 * Redacts PII and detects prompt injection before returning sanitized text.
 * Never writes anything to disk.
 */
export async function parseResumeInMemory(file) {
  if (!file || !file.buffer) {
    throw new Error('No resume buffer provided for in-memory parsing.');
  }

  let workingBuffer = file.buffer;
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = file.mimetype || '';

  try {
    let rawText = '';

    if (ext === '.pdf' || mime === 'application/pdf') {
      const parsed = await pdfParse(workingBuffer);
      rawText = parsed?.text || '';
    } else if (
      ext === '.docx' ||
      mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const result = await mammoth.extractRawText({ buffer: workingBuffer });
      rawText = result?.value || '';
    } else {
      throw new Error('Unsupported resume format. Please upload a PDF or DOCX file.');
    }

    const normalized = rawText
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (normalized.length < 40) {
      throw new Error(
        'Could not extract readable text from this resume. Please upload a text-based PDF or DOCX (not a scanned image).'
      );
    }

    const injectionFlags = detectPromptInjection(normalized);
    const { cleanText, redactedCount, types } = redactPII(normalized.slice(0, MAX_RESUME_CHARS));

    return {
      sanitizedText: cleanText,
      charCount: cleanText.length,
      redactedPiiCount: redactedCount,
      redactedPiiTypes: types,
      securityFlags: injectionFlags,
      metadata: {
        fileName: path.basename(file.originalname || 'resume'),
        mimeType: mime,
        sizeBytes: file.size || workingBuffer.length,
      },
    };
  } finally {
    // Explicitly release and zero out buffer reference immediately
    if (Buffer.isBuffer(workingBuffer)) {
      workingBuffer.fill(0);
    }
    workingBuffer = null;
    if (file) {
      file.buffer = null;
    }
  }
}
