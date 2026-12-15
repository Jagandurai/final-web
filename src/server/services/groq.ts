/** Minimal server-only Groq client. The key never leaves this module. */
const URL = "https://api.groq.com/openai/v1/chat/completions";

export const aiStatus = () => ({
  configured: Boolean(process.env.GROQ_API_KEY && process.env.GROQ_MODEL),
  model: process.env.GROQ_MODEL ?? "",
});

/** Returns the parsed JSON object, or null on any failure so the guided flow can take over. */
export async function extractJson(system: string, user: string): Promise<unknown> {
  const { GROQ_API_KEY: key, GROQ_MODEL: model } = process.env;
  if (!key || !model) return null;
  const body = JSON.stringify({
    model,
    temperature: 0,
    max_completion_tokens: 1200,
    ...(model.includes("gpt-oss") && { reasoning_effort: "low" }),
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  // One retry, only for network errors and server faults; rate limits fall back at once.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(URL, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (res.status >= 500) continue;
      if (!res.ok) {
        console.warn(`Groq request failed with status ${res.status}`);
        return null;
      }
      return JSON.parse((await res.json()).choices[0].message.content);
    } catch (error) {
      if ((error as Error).name === "TimeoutError") break;
    }
  }
  console.warn("Groq unavailable; using the guided flow");
  return null;
}

export const visionStatus = () => ({
  configured: Boolean(process.env.GROQ_API_KEY && process.env.GROQ_VISION_MODEL),
  model: process.env.GROQ_VISION_MODEL ?? "",
});

export type VisionResult =
  | { ok: true; data: Record<string, unknown>; model: string }
  | { ok: false; retryAfter?: number; error: string };

/**
 * One photograph plus an instruction, answered by the separate vision model. The key and the
 * photograph address stay on the server. A rate limit is reported with how long to wait, never retried here.
 */
export async function visionJson(system: string, text: string, imageUrl: string): Promise<VisionResult> {
  const { GROQ_API_KEY: key, GROQ_VISION_MODEL: model } = process.env;
  if (!key || !model) return { ok: false, error: "No vision model is configured" };
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_completion_tokens: 900,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: [{ type: "text", text }, { type: "image_url", image_url: { url: imageUrl } }] },
        ],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(40_000),
    });
    if (res.status === 429) {
      const body = await res.text();
      const wait = Number(res.headers.get("retry-after")) || Number(/try again in ([\d.]+)s/.exec(body)?.[1]) || 20;
      return { ok: false, retryAfter: Math.ceil(wait) + 1, error: "The AI service is busy" };
    }
    if (!res.ok) {
      console.warn(`Groq vision request failed with status ${res.status}`);
      return { ok: false, error: `The AI service returned an error (${res.status})` };
    }
    const content: string = (await res.json()).choices[0].message.content ?? "";
    const json = content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    const data = JSON.parse(json.slice(json.indexOf("{"), json.lastIndexOf("}") + 1));
    return { ok: true, data, model };
  } catch (error) {
    return { ok: false, error: (error as Error).name === "TimeoutError" ? "The AI service took too long" : "The AI answer could not be read" };
  }
}

export type TextResult = { ok: true; data: Record<string, unknown> } | { ok: false; error: string };

/**
 * Longer answers than extractJson allows (articles, rewrites). Same Groq text model and key,
 * a larger token budget and timeout. Failures are reported, never thrown, so the editor keeps its text.
 */
export async function generateJson(system: string, user: string, opts: { maxTokens?: number; timeoutMs?: number; temperature?: number } = {}): Promise<TextResult> {
  const { GROQ_API_KEY: key, GROQ_MODEL: model } = process.env;
  if (!key || !model) return { ok: false, error: "The AI writing service is not configured" };
  const body = JSON.stringify({
    model,
    temperature: opts.temperature ?? 0.6,
    max_completion_tokens: opts.maxTokens ?? 6000,
    ...(model.includes("gpt-oss") && { reasoning_effort: "low" }),
    response_format: { type: "json_object" },
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(URL, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(opts.timeoutMs ?? 55_000),
      });
      if (res.status === 429) return { ok: false, error: "The AI service is busy. Please try again in a minute." };
      if (res.status >= 500) continue;
      if (!res.ok) {
        console.warn(`Groq request failed with status ${res.status}`);
        return { ok: false, error: `The AI service returned an error (${res.status})` };
      }
      const content: string = (await res.json()).choices?.[0]?.message?.content ?? "";
      const text = content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      return { ok: true, data: JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) };
    } catch (error) {
      if ((error as Error).name === "TimeoutError") return { ok: false, error: "The AI service took too long. Please try again." };
      if (error instanceof SyntaxError) return { ok: false, error: "The AI answer could not be read. Please try again." };
    }
  }
  return { ok: false, error: "The AI service is unavailable right now" };
}
