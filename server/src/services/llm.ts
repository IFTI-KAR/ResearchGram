import { config } from '../config.js';
import { UpstreamError } from '../utils/http.js';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

type ResolvedProvider = 'groq' | 'gemini' | 'openai' | 'anthropic';

export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

/** Round-robin index and per-key cooldown timestamps for Groq key failover. */
let groqCursor = 0;
const groqCooldown = new Map<string, number>();

export function pickGroqKeys(keys: string[] = config.groqApiKeys, maxAttempts = 4): string[] {
  if (keys.length === 0) return [];
  const now = Date.now();
  const start = groqCursor % keys.length;
  groqCursor = (groqCursor + 1) % keys.length;
  const rotated = [...keys.slice(start), ...keys.slice(0, start)];
  const healthy = rotated.filter((k) => (groqCooldown.get(k) ?? 0) <= now);
  const cooling = rotated.filter((k) => (groqCooldown.get(k) ?? 0) > now);
  return [...healthy, ...cooling].slice(0, Math.min(maxAttempts, keys.length));
}

function coolKey(key: string, status: number) {
  const ms = status === 401 || status === 403 ? 10 * 60_000 : 60_000;
  groqCooldown.set(key, Date.now() + ms);
}

export function isLlmConfigured(): boolean {
  return (
    config.groqApiKeys.length > 0 || config.geminiApiKey.length > 0 || config.llmApiKey.length > 0
  );
}

export function resolveProvider(
  opts: {
    explicit?: string;
    model?: string;
    apiKey?: string;
    baseUrl?: string;
  } = {},
): { provider: ResolvedProvider; model: string; baseUrl?: string } {
  const explicit = (opts.explicit ?? config.llmProvider).toLowerCase();
  const rawModel = opts.model ?? config.llmModel;
  const modelHint = rawModel.toLowerCase();
  const apiKey = opts.apiKey ?? config.llmApiKey;
  const baseUrl = opts.baseUrl ?? config.llmBaseUrl;
  let provider: ResolvedProvider;

  if (
    explicit === 'groq' ||
    explicit === 'gemini' ||
    explicit === 'openai' ||
    explicit === 'anthropic'
  ) {
    provider = explicit;
  } else if (baseUrl) {
    provider = baseUrl.includes('groq.com') ? 'groq' : 'openai';
  } else if (modelHint.startsWith('claude') || apiKey.startsWith('sk-ant-')) {
    provider = 'anthropic';
  } else if (
    modelHint.startsWith('gemini') ||
    apiKey.startsWith('AIza') ||
    apiKey.startsWith('AQ.')
  ) {
    provider = 'gemini';
  } else if (
    apiKey.startsWith('gsk_') ||
    modelHint.includes('gpt-oss') ||
    modelHint.includes('llama') ||
    modelHint.includes('mixtral') ||
    modelHint.includes('versatile') ||
    modelHint.includes('qwen')
  ) {
    provider = 'groq';
  } else if (
    modelHint.startsWith('gpt') ||
    modelHint.startsWith('o1') ||
    modelHint.startsWith('o3') ||
    apiKey.startsWith('sk-')
  ) {
    provider = 'openai';
  } else if (config.groqApiKeys.length > 0) {
    provider = 'groq';
  } else if (config.geminiApiKey.length > 0) {
    provider = 'gemini';
  } else {
    provider = 'groq';
  }

  const defaultModel =
    provider === 'groq'
      ? 'openai/gpt-oss-120b'
      : provider === 'gemini'
        ? config.geminiModel
        : provider === 'anthropic'
          ? 'claude-3-5-haiku-latest'
          : 'gpt-4o-mini';

  const resolvedBase =
    provider === 'groq'
      ? baseUrl || GROQ_BASE_URL
      : provider === 'openai'
        ? baseUrl || 'https://api.openai.com/v1'
        : undefined;

  return { provider, model: rawModel || defaultModel, baseUrl: resolvedBase };
}

/** Extract JSON object/array from an LLM response that may wrap output in markdown fences. */
export function parseLlmJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1]!.trim() : trimmed;
  const attempt = (s: string): T => JSON.parse(s) as T;
  const repair = (s: string) =>
    Array.from(s, (ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch))
      .join('')
      // Strip trailing commas before } or ]
      .replace(/,\s*([}\]])/g, '$1');

  for (const s of [candidate, repair(candidate)]) {
    try {
      return attempt(s);
    } catch {
      /* try slice */
    }
  }
  const start = candidate.search(/[{[]/);
  const end = Math.max(candidate.lastIndexOf('}'), candidate.lastIndexOf(']'));
  if (start >= 0 && end > start) {
    const sliced = candidate.slice(start, end + 1);
    for (const s of [sliced, repair(sliced)]) {
      try {
        return attempt(s);
      } catch {
        /* continue */
      }
    }
  }
  throw new UpstreamError('LLM', 'Model returned invalid JSON');
}

async function callGeminiText(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  opts: { json?: boolean; maxTokens: number; temperature: number },
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature: opts.temperature,
        maxOutputTokens: opts.maxTokens,
        ...(opts.json ? { responseMimeType: 'application/json' } : {}),
      },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new UpstreamError('Gemini', `HTTP ${res.status}`, res.status);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text) throw new UpstreamError('Gemini', 'Empty response');
  return text;
}

async function callOpenAiCompatText(
  base: string,
  label: string,
  apiKey: string,
  model: string,
  system: string,
  user: string,
  opts: { json?: boolean; maxTokens: number; temperature: number },
): Promise<string> {
  const isReasoning = /gpt-oss|^o[134]/i.test(model);
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: opts.temperature,
      max_tokens: isReasoning ? Math.max(opts.maxTokens, 4096) : opts.maxTokens,
      ...(isReasoning && label === 'Groq' ? { reasoning_effort: 'low' } : {}),
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new UpstreamError(label, `HTTP ${res.status}`, res.status);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text) throw new UpstreamError(label, 'Empty response');
  return text;
}

export async function llmText(
  system: string,
  user: string,
  opts: { json?: boolean; maxTokens?: number; temperature?: number } = {},
): Promise<string> {
  if (!isLlmConfigured()) throw new UpstreamError('LLM', 'LLM_API_KEY is not configured');
  const { provider, model, baseUrl } = resolveProvider();
  const maxTokens = opts.maxTokens ?? 1400;
  const temperature = opts.temperature ?? 0.3;

  if (provider === 'gemini') {
    const key = config.geminiApiKey || config.llmApiKey;
    return callGeminiText(key, model, system, user, { json: opts.json, maxTokens, temperature });
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.llmApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        system,
        messages: [{ role: 'user', content: user }],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw new UpstreamError('Anthropic', `HTTP ${res.status}`, res.status);
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text =
      data.content
        ?.filter((c) => c.type === 'text')
        .map((c) => c.text ?? '')
        .join('') ?? '';
    if (!text) throw new UpstreamError('Anthropic', 'Empty response');
    return text;
  }

  if (provider === 'groq') {
    const base = baseUrl || GROQ_BASE_URL;
    const keys = pickGroqKeys();
    let lastErr: unknown;
    for (const key of keys) {
      try {
        return await callOpenAiCompatText(base, 'Groq', key, model, system, user, {
          json: opts.json,
          maxTokens,
          temperature,
        });
      } catch (err) {
        lastErr = err;
        if (
          err instanceof UpstreamError &&
          err.status &&
          [401, 403, 429, 500, 502, 503].includes(err.status)
        ) {
          coolKey(key, err.status);
          continue;
        }
        break;
      }
    }
    // Cross-provider failover to Gemini if configured
    if (config.geminiApiKey) {
      return callGeminiText(config.geminiApiKey, config.geminiModel, system, user, {
        json: opts.json,
        maxTokens,
        temperature,
      });
    }
    throw lastErr ?? new UpstreamError('Groq', 'No Groq API keys configured');
  }

  // OpenAI & custom OpenAI-compatible
  return callOpenAiCompatText(
    baseUrl || 'https://api.openai.com/v1',
    'OpenAI',
    config.llmApiKey,
    model,
    system,
    user,
    { json: opts.json, maxTokens, temperature },
  );
}

export async function llmJson<T>(
  system: string,
  user: string,
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<T> {
  try {
    const raw = await llmText(system, user, { ...opts, json: true });
    return parseLlmJson<T>(raw);
  } catch (err) {
    // If Groq/primary returned truncated/malformed JSON and Gemini fallback is available, retry once on Gemini
    const { provider } = resolveProvider();
    if (provider !== 'gemini' && config.geminiApiKey) {
      const raw = await callGeminiText(config.geminiApiKey, config.geminiModel, system, user, {
        json: true,
        maxTokens: opts.maxTokens ?? 2400,
        temperature: opts.temperature ?? 0.25,
      });
      return parseLlmJson<T>(raw);
    }
    throw err;
  }
}

async function consumeSse(
  res: Response,
  format: 'gemini' | 'anthropic' | 'openai',
  onDelta: (chunk: string) => void,
): Promise<void> {
  if (!res.body) throw new UpstreamError(format, 'Empty stream body');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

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
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as Record<string, unknown>;
        let delta = '';
        if (format === 'gemini') {
          const cands = parsed.candidates as
            { content?: { parts?: { text?: string }[] } }[] | undefined;
          delta = cands?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
        } else if (format === 'anthropic') {
          if (parsed.type === 'content_block_delta') {
            delta = (parsed.delta as { text?: string } | undefined)?.text ?? '';
          }
        } else {
          const choices = parsed.choices as { delta?: { content?: string } }[] | undefined;
          delta = choices?.[0]?.delta?.content ?? '';
        }
        if (delta) onDelta(delta);
      } catch {
        /* ignore partial SSE frames */
      }
    }
  }
}

async function streamGemini(
  apiKey: string,
  model: string,
  system: string,
  messages: ChatMessage[],
  onDelta: (chunk: string) => void,
  signal?: AbortSignal,
) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      generationConfig: { temperature: 0.35, maxOutputTokens: 1600 },
    }),
    signal,
  });
  if (!res.ok) throw new UpstreamError('Gemini', `HTTP ${res.status}`, res.status);
  await consumeSse(res, 'gemini', onDelta);
}

/** Stream chat completion tokens across Groq (with key rotation + Gemini fallback), Gemini, Anthropic, or OpenAI. */
export async function llmStream(
  system: string,
  messages: ChatMessage[],
  onDelta: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!isLlmConfigured()) throw new UpstreamError('LLM', 'LLM_API_KEY is not configured');
  const { provider, model, baseUrl } = resolveProvider();

  if (provider === 'gemini') {
    await streamGemini(
      config.geminiApiKey || config.llmApiKey,
      model,
      system,
      messages,
      onDelta,
      signal,
    );
    return;
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.llmApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1600,
        temperature: 0.35,
        stream: true,
        system,
        messages,
      }),
      signal,
    });
    if (!res.ok) throw new UpstreamError('Anthropic', `HTTP ${res.status}`, res.status);
    await consumeSse(res, 'anthropic', onDelta);
    return;
  }

  if (provider === 'groq') {
    const base = baseUrl || GROQ_BASE_URL;
    const keys = pickGroqKeys();
    let lastErr: unknown;
    for (const key of keys) {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.35,
          max_tokens: 2048,
          stream: true,
          messages: [{ role: 'system', content: system }, ...messages],
        }),
        signal,
      });
      if (res.ok) {
        await consumeSse(res, 'openai', onDelta);
        return;
      }
      lastErr = new UpstreamError('Groq', `HTTP ${res.status}`, res.status);
      if ([401, 403, 429, 500, 502, 503].includes(res.status)) {
        coolKey(key, res.status);
        continue;
      }
      break;
    }
    if (config.geminiApiKey) {
      await streamGemini(
        config.geminiApiKey,
        config.geminiModel,
        system,
        messages,
        onDelta,
        signal,
      );
      return;
    }
    throw lastErr ?? new UpstreamError('Groq', 'No Groq API keys configured');
  }

  const res = await fetch(`${baseUrl || 'https://api.openai.com/v1'}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.llmApiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      max_tokens: 2048,
      stream: true,
      messages: [{ role: 'system', content: system }, ...messages],
    }),
    signal,
  });
  if (!res.ok) throw new UpstreamError('OpenAI', `HTTP ${res.status}`, res.status);
  await consumeSse(res, 'openai', onDelta);
}
