import { z } from "zod";
import { connection } from "next/server";
import {
  configuration,
  startRun,
  abortRun,
  recoverRuns,
} from "@/lib/server/agent";
import {
  db,
  createSession,
  listSessions,
  sessionView,
  sessionRow,
  savePlan,
} from "@/lib/server/db";
import { catalog } from "@/lib/server/catalog";
import {
  checkout,
  quote,
  registerDomain,
  deploy,
  cancelCheckout,
} from "@/lib/server/billing";
import { exportProject } from "@/lib/server/export";
import {
  json,
  failure,
  localRequest,
  jsonBody,
  requestOrigin,
} from "@/lib/server/http";
import { planSchema, agentModelSchema } from "@/lib/contracts";
type Context = { params: Promise<{ path?: string[] }> };
export async function GET(req: Request, ctx: Context) {
  await connection();
  try {
    localRequest(req);
    recoverRuns();
    const parts = (await ctx.params).path ?? [];
    if (!parts.length)
      return json({
        sessions: listSessions(),
        configuration: configuration(),
        catalog: catalog(),
        lifetimeUsage: db()
          .prepare(
            "SELECT provider,COUNT(*) calls,SUM(input) input,SUM(output) output,COALESCE(SUM(nano_usd),0) nanoUsd,SUM(nano_usd IS NULL) unknown FROM app_usage GROUP BY provider",
          )
          .all(),
      });
    const [id, action] = parts;
    sessionRow(id);
    if (action === "events") {
      const url = new URL(req.url);
      let cursor = Number(
        req.headers.get("last-event-id") ?? url.searchParams.get("after") ?? 0,
      );
      if (!Number.isSafeInteger(cursor) || cursor < 0) cursor = 0;
      let timer: ReturnType<typeof setInterval> | undefined;
      const stream = new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          let stopped = false;
          const stop = () => {
            if (stopped) return;
            stopped = true;
            if (timer) clearInterval(timer);
            try {
              controller.close();
            } catch {}
          };
          const poll = () => {
            if (stopped) return;
            try {
              const rows = db()
                .prepare(
                  "SELECT id,kind,data FROM app_events WHERE session_id=? AND id>? ORDER BY id LIMIT 100",
                )
                .all(id, cursor) as {
                id: number;
                kind: string;
                data: string;
              }[];
              for (const r of rows) {
                controller.enqueue(
                  encoder.encode(
                    `id: ${r.id}\ndata: ${JSON.stringify({ kind: r.kind, data: JSON.parse(r.data) })}\n\n`,
                  ),
                );
                cursor = r.id;
              }
              controller.enqueue(encoder.encode(": heartbeat\n\n"));
            } catch {
              stop();
            }
          };
          poll();
          timer = setInterval(poll, 700);
          req.signal.addEventListener("abort", stop, { once: true });
        },
        cancel() {
          if (timer) clearInterval(timer);
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
    }
    if (action === "quote") return json(quote(id));
    if (action === "export")
      return new Response(Buffer.from(exportProject(id)), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="recall-${id.slice(0, 8)}.zip"`,
          "Cache-Control": "no-store",
        },
      });
    return json(sessionView(id));
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request, ctx: Context) {
  try {
    localRequest(req, true);
    recoverRuns();
    const parts = (await ctx.params).path ?? [];
    const input = await jsonBody(req);
    if (!parts.length) {
      const data = z
        .object({ title: z.string().max(120).optional() })
        .parse(input);
      return json({ id: createSession(data.title) });
    }
    const [id, action] = parts;
    sessionRow(id);
    if (action === "prompt") {
      const p = z
        .object({
          prompt: z.string().trim().min(1).max(4000),
          model: agentModelSchema.optional(),
        })
        .parse(input);
      return json({ runId: startRun(id, p.prompt, p.model) });
    }
    if (action === "abort") {
      await abortRun(id);
      return json({ ok: true });
    }
    if (action === "plan") {
      if (sessionView(id).running)
        throw new Error("Wait for the active run before editing manually.");
      const plan = planSchema.parse(input);
      return json({ revision: savePlan(id, plan) });
    }
    if (action === "checkout")
      return json(await checkout(id, requestOrigin(req)));
    if (action === "cancel-checkout") {
      await cancelCheckout(id);
      return json({ ok: true });
    }
    if (action === "domain")
      return json(
        registerDomain(
          id,
          z.object({ domain: z.string().max(253) }).parse(input).domain,
        ),
      );
    if (action === "deploy")
      return json(
        deploy(
          id,
          z.object({ domain: z.string().max(253) }).parse(input).domain,
        ),
      );
    return json({ error: "Unknown operation" });
  } catch (e) {
    return failure(e);
  }
}
