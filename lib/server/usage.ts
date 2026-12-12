import "server-only";
import { randomUUID } from "node:crypto";
import { db, event } from "./db";
export function rate(name: string): number | null {
  const v = process.env[name];
  if (!v?.trim()) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function recordUsage(
  sessionId: string,
  runId: string,
  provider: "azure" | "gemini" | "jev",
  model: string,
  input: number,
  output: number,
  cached = 0,
  outcome = "success",
  key = randomUUID(),
) {
  // Gemini standard paid text list-price estimate; free-tier invoices can be lower.
  const inputRate =
    provider === "gemini"
      ? (rate("GEMINI_INPUT_USD_PER_MILLION") ?? 0.1)
      : provider === "jev"
        ? 0.042
        : rate("AZURE_INPUT_USD_PER_MILLION");
  const outputRate =
    provider === "gemini"
      ? (rate("GEMINI_OUTPUT_USD_PER_MILLION") ?? 0.4)
      : provider === "jev"
        ? 0
        : rate("AZURE_OUTPUT_USD_PER_MILLION");
  const cacheRate =
    provider === "gemini"
      ? (rate("GEMINI_CACHED_USD_PER_MILLION") ?? 0.01)
      : provider === "jev"
        ? 0
        : rate("AZURE_CACHED_USD_PER_MILLION");
  const known =
    !outcome.includes("unknown") &&
    inputRate !== null &&
    outputRate !== null &&
    (cached === 0 || cacheRate !== null);
  const nano = known
    ? Math.round(
        ((input - cached) * inputRate! +
          output * outputRate! +
          cached * (cacheRate ?? 0)) *
          1000,
      )
    : null;
  db()
    .prepare("INSERT OR IGNORE INTO app_usage VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .run(
      key,
      sessionId,
      runId,
      provider,
      model,
      input,
      output,
      nano,
      JSON.stringify({
        inputRate,
        outputRate,
        cacheRate,
        cached,
        estimated: true,
        fx: rate("USD_INR_RATE"),
        fxDate: process.env.USD_INR_RATE_DATE ?? null,
      }),
      new Date().toISOString(),
      outcome,
    );
  event(sessionId, "usage", { provider, input, output });
}
