// The only file that knows which AI provider is used. Plain HTTPS, no SDK.
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { logger } from '../utils/logger.js';

export interface Part {
  text?: string;
  thought?: boolean;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
}
export interface Content {
  role: 'user' | 'model';
  parts: Part[];
}
export interface Tool {
  name: string;
  description: string;
  parameters?: Record<string, unknown>;
}

export async function generate(system: string, contents: Content[], tools: Tool[]): Promise<Content> {
  if (env.AI_PROVIDER !== 'google' || !env.AI_API_KEY) {
    throw new AppError('The AI Copilot is not configured on this server', 503, 'AI_NOT_CONFIGURED');
  }
  const model = env.AI_MODEL || 'gemini-flash-lite-latest';
  const apiKey = env.AI_API_KEY;
  const send = () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    // The key goes in a header so it never appears in a URL or log
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      tools: [{ functionDeclarations: tools }],
    }),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);

  let res = await send();
  // Overload errors are usually brief
  if (res?.status === 503) {
    await new Promise((r) => setTimeout(r, 1500));
    res = await send();
  }

  if (res?.status === 429) {
    throw new AppError('The AI service is over its usage limit. Try again later.', 429, 'AI_QUOTA');
  }
  const body = res?.ok
    ? ((await res.json()) as { candidates?: { content?: Content }[] })
    : null;
  const content = body?.candidates?.[0]?.content;
  if (!content?.parts) {
    logger.warn(`AI request failed: HTTP ${res?.status ?? 'no response'}`);
    throw new AppError('The AI service did not answer. Please try again.', 502, 'AI_UNAVAILABLE');
  }
  return content;
}
