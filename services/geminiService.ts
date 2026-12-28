import { FileAttachment, Flashcard, StudyPlanItem } from "../types";

export interface ChatHistoryItem {
  role: 'user' | 'model';
  text: string;
}

export interface ClientChatSession {
  history: ChatHistoryItem[];
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore JSON parse failures
  }
  return fallback;
}

export const createChatSession = (
  initialHistory: Array<{ role: 'user' | 'model'; text: string }> = []
): ClientChatSession => {
  return {
    history: initialHistory
      .filter((m) => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
      .slice(-20)
      .map((m) => ({ role: m.role, text: m.text })),
  };
};

export const sendMessageStream = async (
  chat: ClientChatSession | null,
  text: string,
  attachments: FileAttachment[] = []
): Promise<AsyncIterable<{ text?: string }>> => {
  const response = await fetch('/api/gemini/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: text,
      attachments,
      history: chat?.history ?? [],
    }),
  });

  if (!response.ok) {
    const msg = await readErrorMessage(
      response,
      'Sorry, I encountered an error connecting to the AI coach. Please try again.'
    );
    throw new Error(msg);
  }

  if (!response.body) {
    throw new Error('Streaming response is not available from the server.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  return (async function* () {
    let buffer = '';
    let fullText = '';
    let recorded = false;

    const recordTurn = () => {
      if (!recorded && chat && (text.trim() || fullText.trim())) {
        recorded = true;
        if (text.trim()) {
          chat.history.push({ role: 'user', text });
        }
        if (fullText.trim()) {
          chat.history.push({ role: 'model', text: fullText });
        }
        if (chat.history.length > 20) {
          chat.history = chat.history.slice(-20);
        }
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          if (payload === '[DONE]') {
            recordTurn();
            return;
          }

          let parsed: { text?: string; error?: string };
          try {
            parsed = JSON.parse(payload);
          } catch {
            continue;
          }

          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (parsed.text) {
            fullText += parsed.text;
            yield { text: parsed.text };
          }
        }
      }

      if (buffer.trim().startsWith('data:')) {
        const payload = buffer.trim().slice(5).trim();
        if (payload && payload !== '[DONE]') {
          try {
            const parsed = JSON.parse(payload) as { text?: string; error?: string };
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.text) {
              fullText += parsed.text;
              yield { text: parsed.text };
            }
          } catch (err) {
            if (err instanceof Error && err.message && !(err instanceof SyntaxError)) {
              throw err;
            }
          }
        }
      }

      recordTurn();
    } finally {
      reader.releaseLock();
    }
  })();
};

export const generateFlashcards = async (
  topic: string,
  textContext: string
): Promise<Array<Pick<Flashcard, 'front' | 'back' | 'difficulty'>>> => {
  const response = await fetch('/api/gemini/flashcards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, textContext }),
  });

  if (!response.ok) {
    const msg = await readErrorMessage(response, 'Failed to generate flashcards.');
    throw new Error(msg);
  }

  const data = await response.json();
  return Array.isArray(data.flashcards) ? data.flashcards : [];
};

export const summarizeNotes = async (textContext: string): Promise<string> => {
  const response = await fetch('/api/gemini/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ textContext }),
  });

  if (!response.ok) {
    const msg = await readErrorMessage(response, 'Failed to summarize notes.');
    throw new Error(msg);
  }

  const data = await response.json();
  return typeof data.summary === 'string' ? data.summary : 'Could not generate summary.';
};

export const generateMotivation = async (): Promise<string> => {
  const response = await fetch('/api/gemini/motivation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    const msg = await readErrorMessage(response, 'Failed to load daily motivation.');
    throw new Error(msg);
  }

  const data = await response.json();
  if (typeof data.quote === 'string' && data.quote.trim()) {
    return data.quote.trim();
  }
  throw new Error('No motivation quote returned.');
};

export const generateStudyPlan = async (
  goals: string
): Promise<Array<Omit<StudyPlanItem, 'id'>>> => {
  const response = await fetch('/api/gemini/study-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goals }),
  });

  if (!response.ok) {
    const msg = await readErrorMessage(response, 'Failed to generate study plan.');
    throw new Error(msg);
  }

  const data = await response.json();
  return Array.isArray(data.plan) ? data.plan : [];
};
