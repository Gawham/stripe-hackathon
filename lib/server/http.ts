import "server-only";
export function requestOrigin(request: Request) {
  // Next may normalize request.url to localhost; preserve the browser's validated loopback Host.
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/.test(host))
    throw new Error(
      "This demo is local-only. Add authentication before exposing it.",
    );
  return `${new URL(request.url).protocol}//${host}`;
}
export function localRequest(request: Request, mutation = false) {
  const expected = requestOrigin(request);
  const origin = request.headers.get("origin");
  if (mutation && origin && origin !== expected)
    throw new Error("Cross-origin request rejected");
}
export async function jsonBody(request: Request) {
  const text = await request.text();
  if (text.length > 40000) throw new Error("Request too large");
  return JSON.parse(text);
}
export function failure(e: unknown, status = 400) {
  const text = e instanceof Error ? e.message : "Request failed";
  const safe = /stripe|api key|authorization|request id/i.test(text)
    ? "Stripe request failed. Check sandbox configuration and account capabilities."
    : text;
  return Response.json(
    { error: safe.slice(0, 300) },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
export function json(value: unknown) {
  return Response.json(value, { headers: { "Cache-Control": "no-store" } });
}
