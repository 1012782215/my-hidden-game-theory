import { jevReady, readConfig } from "./config.ts";

const JEV_TIMEOUT_MS = 2000;

export async function askJev(state: unknown, questions: Record<string, unknown>): Promise<Record<string, { choice?: string }> | null> {
  if (!jevReady()) return null;
  const config = readConfig();
  try {
    const response = await fetch(`${config.jev.baseUrl}/v1/systemone`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.jev.apiKey}`,
      },
      body: JSON.stringify({ model: config.jev.model, state, questions }),
      signal: AbortSignal.timeout(JEV_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { answers?: Record<string, { choice?: string }> };
    return data.answers ?? null;
  } catch {
    return null;
  }
}
