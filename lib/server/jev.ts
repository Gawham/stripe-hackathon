import "server-only";
import { catalog, componentSummary } from "./catalog";
import { event } from "./db";
import { recordUsage } from "./usage";
export async function rankedCatalog(
  query: string,
  sessionId: string,
  runId: string,
  signal?: AbortSignal,
) {
  const all = catalog().filter((x) => x.supported);
  const account = process.env.CLOUDFLARE_ACCOUNT_ID,
    token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) {
    event(sessionId, "notice", {
      text: "Jev is not configured; using bounded catalogue metadata without semantic ranking.",
    });
    return { ranked: false, components: all.map(componentSummary) };
  }
  const questions = Object.fromEntries(
    all.map((c, i) => [
      `c${i}`,
      {
        type: "noul",
        instructions: {
          question:
            "Is this component useful for the requested website? Judge its specific role, not generic keyword overlap.",
          request: query,
          component: { name: c.name, category: c.category },
        },
      },
    ]),
  );
  let recorded = false;
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "cf-aig-skip-cache": "true",
          ...(process.env.CLOUDFLARE_AI_GATEWAY_ID
            ? { "cf-aig-gateway-id": process.env.CLOUDFLARE_AI_GATEWAY_ID }
            : {}),
        },
        body: JSON.stringify({
          model: "typesafe/jev",
          input: { state: { request: query }, questions },
        }),
        signal: AbortSignal.any([
          signal ?? new AbortController().signal,
          AbortSignal.timeout(45000),
        ]),
      },
    );
    if (!response.ok) {
      throw new Error(
        `Jev request failed (HTTP ${response.status}). No semantic ranking was performed.`,
      );
    }
    const envelope = await response.json();
    let result = envelope.result;
    if (result?.result) result = result.result;
    if (!result?.answers || !result?.usage)
      throw new Error("Jev returned an unsupported response");
    recordUsage(
      sessionId,
      runId,
      "jev",
      result.model ?? "typesafe/jev",
      result.usage.input_tokens ?? 0,
      result.usage.output_tokens ?? 0,
    );
    recorded = true;
    return {
      ranked: true,
      components: all
        .map((c, i) => ({
          ...componentSummary(c),
          relevance: Number(result.answers[`c${i}`]?.noul ?? 0),
        }))
        .sort((a, b) => b.relevance - a.relevance)
        .slice(0, 14),
    };
  } catch (e) {
    if (!recorded)
      recordUsage(
        sessionId,
        runId,
        "jev",
        "typesafe/jev",
        0,
        0,
        0,
        "failed-usage-unknown",
      );
    throw e;
  }
}
