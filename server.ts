import dotenv from 'dotenv';
import express from 'express';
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

  const anyErr = err as { status?: number; statusCode?: number; code?: number; message?: string };
  const status = anyErr?.status || anyErr?.statusCode || anyErr?.code || 500;
  const rawMessage = typeof anyErr?.message === 'string' ? anyErr.message : '';

  if (status === 400 && /API_KEY_INVALID|API key/i.test(rawMessage)) {
    return {
      status: 400,
      message: 'The configured Gemini API key is invalid. Please check it in Settings > Secrets.',
    };
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Permission denied by Gemini API. Please check your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota exceeded. Please try again shortly or check your API key quota in Settings > Secrets.',
    };
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 404,
      message: 'The requested AI model could not be found.',
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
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
      const anyErr = err as { status?: number; statusCode?: number };
      const status = anyErr?.status || anyErr?.statusCode;
      const isTransient = status === 429 || status === 500 || status === 503 || status === 504;
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function isAllowedAttachmentMime(mimeType: string): boolean {
  return (
    mimeType === 'application/pdf' ||
    mimeType === 'text/plain' ||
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

function sanitizeAttachments(raw: unknown): AttachmentInput[] {
  if (!Array.isArray(raw)) return [];
  const items: AttachmentInput[] = [];
  for (const entry of raw.slice(0, 5)) {
    if (!isPlainObject(entry)) continue;
    const mimeType = typeof entry.mimeType === 'string' ? entry.mimeType.trim().toLowerCase() : '';
    const data = typeof entry.data === 'string' ? entry.data : '';
    if (!mimeType || !data || !isAllowedAttachmentMime(mimeType)) {
      throw new ApiError(400, 'Unsupported or invalid file attachment.');
    }
    const cleanData = stripDataUrlPrefix(data);
    if (!cleanData || cleanData.length > 20_000_000) {
      throw new ApiError(400, 'File attachment is empty or exceeds the size limit.');
    }
    items.push({
      name: typeof entry.name === 'string' ? entry.name.slice(0, 200) : undefined,
      mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
      data: cleanData,
    });
  }
  return items;
}

const app = express();
app.use(express.json({ limit: '25mb' }));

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

    const currentBlocks: InputBlock[] = [];
    for (const att of attachments) {
      if (att.mimeType.startsWith('image/')) {
        currentBlocks.push({
          type: 'image',
          mime_type: att.mimeType,
          data: att.data,
        });
      } else {
        currentBlocks.push({
          type: 'document',
          mime_type: att.mimeType,
          data: att.data,
        });
      }
    }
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
      ai.interactions.create({
        model: MODEL,
        input: inputSteps as Parameters<typeof ai.interactions.create>[0]['input'],
        system_instruction: SYSTEM_INSTRUCTION,
        stream: true,
        store: false,
      })
    );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    req.on('close', () => {
      closed = true;
    });

    try {
      for await (const event of stream) {
        if (closed) break;
        if (
          event.event_type === 'step.delta' &&
          event.delta.type === 'text' &&
          event.delta.text
        ) {
          res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
        }
      }
      if (!closed) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    } catch (streamErr) {
      console.error('Gemini stream error:', streamErr);
      if (!closed) {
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
    } else {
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
      ai.interactions.create({
        model: MODEL,
        input: prompt,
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
      })
    );

    const jsonStr = interaction.output_text?.trim() || '[]';
    const parsed = JSON.parse(jsonStr);
    res.json({ flashcards: Array.isArray(parsed) ? parsed : [] });
  } catch (err) {
    console.error('POST /api/gemini/flashcards failed:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Summarize study notes
app.post('/api/gemini/summarize', async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      throw new ApiError(400, 'Invalid request body.');
    }
    const textContext =
      typeof req.body.textContext === 'string' ? req.body.textContext.trim().slice(0, 25000) : '';

    if (!textContext) {
      throw new ApiError(400, 'Please provide text to summarize.');
    }

    const ai = getGeminiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: `Summarize the following study notes into concise, structured bullet points in English. Highlight key terms and main formulas/takeaways. Context: ${textContext.substring(0, 15000)}`,
        store: false,
      })
    );

    res.json({ summary: interaction.output_text?.trim() || 'Could not generate summary.' });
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
      ai.interactions.create({
        model: MODEL,
        input:
          'Give me a short, powerful, modern motivational quote for a student in English. Include the author if known. Just return the single quote text.',
        store: false,
      })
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
      ai.interactions.create({
        model: MODEL,
        input: prompt,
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
      })
    );

    const jsonStr = interaction.output_text?.trim() || '[]';
    const parsed = JSON.parse(jsonStr);
    res.json({ plan: Array.isArray(parsed) ? parsed : [] });
  } catch (err) {
    console.error('POST /api/gemini/study-plan failed:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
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
