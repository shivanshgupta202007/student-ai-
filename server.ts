import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

dotenv.config({ path: '.env.local' });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

const SYSTEM_INSTRUCTION = `
You are a friendly, encouraging, and highly intelligent AI study coach for students named StudentAI.
Your goal is to help them learn, organize their study life, master difficult concepts, and stay motivated.

Rules:
1. Be friendly, structured, and encouraging.
2. Do NOT provide direct answers to homework questions if it looks like cheating. Instead, explain the concept step-by-step and guide the student to the answer with probing questions.
3. If the user asks for a summary, flashcards, or study schedule, generate clear, structured points.
4. Reference the user's uploaded notes if context is provided.
5. Format mathematical equations or key terms clearly.
`;

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let cachedClient: { key: string; client: GoogleGenAI } | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
    throw new ApiError(
      503,
      'Gemini API key is not configured. Please check the Settings > Secrets panel.'
    );
  }
  if (!cachedClient || cachedClient.key !== apiKey) {
    cachedClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
          retryOptions: {
            attempts: 1,
          },
        },
      }),
    };
  }
  return cachedClient.client;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  if (err instanceof ApiError) {
    return { status: err.status, message: err.message };
  }

  const anyErr = err as { status?: number; statusCode?: number; code?: number | string; message?: string; type?: string };
  if (anyErr?.type === 'entity.too.large') {
    return {
      status: 413,
      message: 'The uploaded file or message is too large. Please try a smaller file (under 15 MB).',
    };
  }
  if (anyErr?.type === 'entity.parse.failed') {
    return {
      status: 400,
      message: 'Invalid JSON in request body.',
    };
  }

  const numericStatus =
    typeof anyErr?.status === 'number'
      ? anyErr.status
      : typeof anyErr?.statusCode === 'number'
        ? anyErr.statusCode
        : typeof anyErr?.code === 'number'
          ? anyErr.code
          : 500;
  const rawMessage = typeof anyErr?.message === 'string' ? anyErr.message : '';

  if (numericStatus === 400 && /API_KEY_INVALID|API key/i.test(rawMessage)) {
    return {
      status: 400,
      message: 'The configured Gemini API key is invalid. Please check it in Settings > Secrets.',
    };
  }
  if (numericStatus === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Permission denied by Gemini API. Please check your API key in Settings > Secrets.',
    };
  }
  if (numericStatus === 429 || /RESOURCE_EXHAUSTED|rate limit/i.test(rawMessage)) {
    const isDailyLimit = /per day|daily|quota/i.test(rawMessage);
    return {
      status: 429,
      message: isDailyLimit
        ? 'Daily Gemini API quota reached for the current key. Please try again later or upgrade to a billing-enabled API key in Settings > Secrets.'
        : 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  if (numericStatus === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 404,
      message: 'The requested AI model could not be found.',
    };
  }
  if (/timeout|ETIMEDOUT|ECONNRESET|fetch failed|network/i.test(rawMessage)) {
    return {
      status: 504,
      message: 'The AI service took too long to respond. Please try again.',
    };
  }

  return {
    status: numericStatus >= 400 && numericStatus < 600 ? numericStatus : 500,
    message: 'Failed to communicate with the AI service. Please try again.',
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const anyErr = err as { status?: number; statusCode?: number; code?: string; message?: string };
      const status = anyErr?.status || anyErr?.statusCode;
      const msg = typeof anyErr?.message === 'string' ? anyErr.message : '';
      const isTransientStatus = status === 500 || status === 503 || status === 504;
      const isTransientNet =
        anyErr?.code === 'ECONNRESET' ||
        anyErr?.code === 'ETIMEDOUT' ||
        /fetch failed|network|socket hang up/i.test(msg);
      if ((!isTransientStatus && !isTransientNet) || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function parseJsonArray(raw: string | undefined): unknown[] {
  if (!raw) return [];
  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    throw new ApiError(502, 'The AI returned an unexpected response format. Please try again.');
  }
}

function isAllowedAttachmentMime(mimeType: string): boolean {
  return (
    mimeType === 'application/pdf' ||
    mimeType === 'text/plain' ||
    mimeType === 'text/markdown' ||
    mimeType === 'image/png' ||
    mimeType === 'image/jpeg' ||
    mimeType === 'image/jpg' ||
    mimeType === 'image/webp' ||
    mimeType === 'image/gif'
  );
}

function stripDataUrlPrefix(data: string): string {
  const idx = data.indexOf('base64,');
  return idx >= 0 ? data.slice(idx + 7) : data;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type InputBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

type HistoryItem = {
  role: 'user' | 'model';
  text: string;
};

type AttachmentInput = {
  name?: string;
  mimeType: string;
  data: string;
};

function sanitizeHistory(raw: unknown): HistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const items: HistoryItem[] = [];
  for (const entry of raw.slice(-20)) {
    if (!isPlainObject(entry)) continue;
    const role = entry.role;
    const text = entry.text;
    if ((role === 'user' || role === 'model') && typeof text === 'string' && text.trim()) {
      items.push({ role, text: text.slice(0, 12000) });
    }
  }
  return items;
}

function sanitizeAttachment(raw: unknown): AttachmentInput {
  if (!isPlainObject(raw)) {
    throw new ApiError(400, 'Invalid file attachment.');
  }
  const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  const data = typeof raw.data === 'string' ? raw.data : '';
  if (!mimeType || !data || !isAllowedAttachmentMime(mimeType)) {
    throw new ApiError(400, 'Unsupported or invalid file attachment. Please use PNG, JPG, WebP, GIF, PDF, TXT, or MD.');
  }
  const cleanData = stripDataUrlPrefix(data);
  if (!cleanData || cleanData.length > 20_000_000) {
    throw new ApiError(400, 'File attachment is empty or exceeds the 15 MB size limit.');
  }
  return {
    name: typeof raw.name === 'string' ? raw.name.slice(0, 200) : undefined,
    mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
    data: cleanData,
  };
}

function sanitizeAttachments(raw: unknown): AttachmentInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 5).map((entry) => sanitizeAttachment(entry));
}

function toAttachmentBlock(att: AttachmentInput): InputBlock {
  if (att.mimeType.startsWith('image/')) {
    return {
      type: 'image',
      mime_type: att.mimeType,
      data: att.data,
    };
  }
  return {
    type: 'document',
    mime_type: att.mimeType,
    data: att.data,
  };
}

const app = express();
app.use(express.json({ limit: '25mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Streaming chat endpoint using Interactions API (stateless)
app.post('/api/gemini/chat/stream', async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      throw new ApiError(400, 'Invalid request body.');
    }
    const message = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 30000) : '';
    const attachments = sanitizeAttachments(req.body.attachments);
    const history = sanitizeHistory(req.body.history);

    if (!message && attachments.length === 0) {
      throw new ApiError(400, 'Please provide a message or attachment.');
    }

    const ai = getGeminiClient();

    const currentBlocks: InputBlock[] = attachments.map(toAttachmentBlock);
    if (message) {
      currentBlocks.push({ type: 'text', text: message });
    }

    const inputSteps =
      history.length > 0
        ? [
            ...history.map((h) =>
              h.role === 'user'
                ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: h.text }] }
                : { type: 'model_output' as const, content: [{ type: 'text' as const, text: h.text }] }
            ),
            { type: 'user_input' as const, content: currentBlocks },
          ]
        : currentBlocks;

    const stream = await withRetry(() =>
      ai.interactions.create(
        {
          model: MODEL,
          input: inputSteps as Parameters<typeof ai.interactions.create>[0]['input'],
          system_instruction: SYSTEM_INSTRUCTION,
          generation_config: { thinking_level: 'low' },
          stream: true,
          store: false,
        },
        { maxRetries: 0 }
      )
    );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    try {
      let emittedText = false;
      for await (const event of stream) {
        if (closed) break;
        if (
          event.event_type === 'step.delta' &&
          event.delta.type === 'text' &&
          event.delta.text
        ) {
          emittedText = true;
          res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
        }
      }
      if (!closed) {
        if (!emittedText) {
          res.write(`data: ${JSON.stringify({ error: 'No response received from the AI coach. Please try again.' })}\n\n`);
        } else {
          res.write('data: [DONE]\n\n');
        }
        res.end();
      }
    } catch (streamErr) {
      console.error('Gemini stream error:', streamErr);
      if (!closed && !res.writableEnded) {
        const formatted = formatGeminiError(streamErr);
        res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
        res.end();
      }
    }
  } catch (err) {
    console.error('POST /api/gemini/chat/stream failed:', err);
    const { status, message } = formatGeminiError(err);
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  }
});

// Generate flashcards JSON
app.post('/api/gemini/flashcards', async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      throw new ApiError(400, 'Invalid request body.');
    }
    const topic = typeof req.body.topic === 'string' ? req.body.topic.trim().slice(0, 500) : '';
    const textContext =
      typeof req.body.textContext === 'string' ? req.body.textContext.slice(0, 20000) : '';

    if (!topic && !textContext.trim()) {
      throw new ApiError(400, 'Please provide a topic or study notes.');
    }

    const ai = getGeminiClient();
    const prompt = `Generate 5-8 high-quality flashcards for the topic: "${topic || 'General Review'}".
Context: ${textContext.substring(0, 10000)}.
IMPORTANT: Ensure the content (front and back) is written in English. Return JSON array format with front, back, and difficulty ('easy', 'medium', 'hard').`;

    const interaction = await withRetry(() =>
      ai.interactions.create(
        {
          model: MODEL,
          input: prompt,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  front: { type: 'string', description: 'Question or concept on front of card' },
                  back: { type: 'string', description: 'Answer or explanation on back' },
                  difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                },
                required: ['front', 'back', 'difficulty'],
              },
            },
          },
        },
        { maxRetries: 0 }
      )
    );

    const parsed = parseJsonArray(interaction.output_text);
    const flashcards = parsed
      .filter((item): item is Record<string, unknown> => isPlainObject(item))
      .map((item) => ({
        front: typeof item.front === 'string' ? item.front.trim() : '',
        back: typeof item.back === 'string' ? item.back.trim() : '',
        difficulty:
          item.difficulty === 'easy' || item.difficulty === 'hard' ? item.difficulty : 'medium',
      }))
      .filter((card) => card.front && card.back);

    if (flashcards.length === 0) {
      throw new ApiError(502, 'Could not generate flashcards from that input. Please add a bit more detail and try again.');
    }
    res.json({ flashcards });
  } catch (err) {
    console.error('POST /api/gemini/flashcards failed:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Summarize study notes (supports optional image/PDF attachment)
app.post('/api/gemini/summarize', async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      throw new ApiError(400, 'Invalid request body.');
    }
    const textContext =
      typeof req.body.textContext === 'string' ? req.body.textContext.trim().slice(0, 25000) : '';
    const hasAttachment = req.body.attachment !== undefined && req.body.attachment !== null;
    const attachment = hasAttachment ? sanitizeAttachment(req.body.attachment) : null;

    if (!textContext && !attachment) {
      throw new ApiError(400, 'Please provide text or a supported file to summarize.');
    }

    const ai = getGeminiClient();
    const prompt = textContext
      ? `Summarize the following study notes into concise, structured bullet points in English. Highlight key terms and main formulas/takeaways. Context: ${textContext.substring(0, 15000)}`
      : 'Extract and summarize the key concepts, terminology, and takeaways from this study material into concise, structured bullet points in English.';

    const input: InputBlock[] = attachment
      ? [toAttachmentBlock(attachment), { type: 'text', text: prompt }]
      : [{ type: 'text', text: prompt }];

    const interaction = await withRetry(() =>
      ai.interactions.create(
        {
          model: MODEL,
          input,
          generation_config: { thinking_level: 'low' },
          store: false,
        },
        { maxRetries: 0 }
      )
    );

    const summary = interaction.output_text?.trim();
    if (!summary) {
      throw new ApiError(502, 'Could not generate a summary. Please try again.');
    }
    res.json({ summary });
  } catch (err) {
    console.error('POST /api/gemini/summarize failed:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Generate motivational quote
app.post('/api/gemini/motivation', async (_req, res) => {
  try {
    const ai = getGeminiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create(
        {
          model: MODEL,
          input:
            'Give me a short, powerful, modern motivational quote for a student in English. Include the author if known. Just return the single quote text.',
          generation_config: { thinking_level: 'minimal' },
          store: false,
        },
        { maxRetries: 0 }
      )
    );

    const quote = interaction.output_text?.trim();
    if (!quote) {
      throw new ApiError(502, 'No quote returned from AI service.');
    }
    res.json({ quote });
  } catch (err) {
    console.error('POST /api/gemini/motivation failed:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Generate study plan JSON
app.post('/api/gemini/study-plan', async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      throw new ApiError(400, 'Invalid request body.');
    }
    const goals = typeof req.body.goals === 'string' ? req.body.goals.trim().slice(0, 10000) : '';

    if (!goals) {
      throw new ApiError(400, 'Please provide study goals.');
    }

    const ai = getGeminiClient();
    const prompt = `Create a realistic study schedule for today based on these goals: "${goals}".
Assume the student has 4-6 hours available. Include breaks (type: break). Output in English.`;

    const interaction = await withRetry(() =>
      ai.interactions.create(
        {
          model: MODEL,
          input: prompt,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string', description: 'Title of session in English' },
                  startTime: { type: 'string', description: '24h format e.g. 09:00' },
                  endTime: { type: 'string', description: '24h format e.g. 10:00' },
                  type: { type: 'string', enum: ['study', 'break', 'review'] },
                },
                required: ['title', 'startTime', 'endTime', 'type'],
              },
            },
          },
        },
        { maxRetries: 0 }
      )
    );

    const parsed = parseJsonArray(interaction.output_text);
    const plan = parsed
      .filter((item): item is Record<string, unknown> => isPlainObject(item))
      .map((item) => ({
        title: typeof item.title === 'string' ? item.title.trim() : '',
        startTime: typeof item.startTime === 'string' ? item.startTime.trim() : '09:00',
        endTime: typeof item.endTime === 'string' ? item.endTime.trim() : '10:00',
        type:
          item.type === 'break' || item.type === 'review' ? item.type : ('study' as const),
      }))
      .filter((session) => session.title);

    if (plan.length === 0) {
      throw new ApiError(502, 'Could not create a study schedule from those goals. Try adding more specific tasks.');
    }
    res.json({ plan });
  } catch (err) {
    console.error('POST /api/gemini/study-plan failed:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// JSON error handler for body-parser / Express errors on /api routes
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('API middleware error:', err);
  const { status, message } = formatGeminiError(err);
  res.status(status).json({ error: message });
});

// Return JSON 404 for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distPath, 'index.html');

  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (fs.existsSync(distIndexPath)) {
        app.use(express.static(distPath));
        app.use((req, res, next) => {
          if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
          res.sendFile(distIndexPath);
        });
      } else {
        throw err;
      }
    }
  } else {
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      res.sendFile(distIndexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
