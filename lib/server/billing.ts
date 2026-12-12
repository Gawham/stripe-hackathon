import "server-only";
import Stripe from "stripe";
import { createHash, createHmac, randomUUID, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { db, sessionRow, transaction, privateRuntimeDir, event } from "./db";
import { manifest, resourceKey } from "./catalog";
import { planSchema } from "@/lib/contracts";
export function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key?.startsWith("sk_test_"))
    throw new Error("Only Stripe sandbox/test keys are allowed.");
  return new Stripe(key, { maxNetworkRetries: 2 });
}
export function quote(id: string) {
  const row = sessionRow(id),
    plan = planSchema.parse(JSON.parse(row.plan));
  const resources = manifest(plan);
  const owned = new Set(
    (
      db()
        .prepare("SELECT resource FROM app_entitlements WHERE session_id=?")
        .all(id) as { resource: string }[]
    ).map((x) => x.resource),
  );
  const due = resources.filter((r) => !owned.has(resourceKey(r)));
  return {
    revision: row.revision,
    resources,
    due,
    amount: due.reduce((a, r) => a + r.cents, 0),
    hash: createHash("sha256")
      .update(JSON.stringify({ plan, resources, domain: row.domain }))
      .digest("hex"),
  };
}
export async function checkout(id: string, origin: string) {
  const q = quote(id);
  if (!q.resources.length)
    throw new Error("Place components before requesting a release.");
  if (q.amount === 0) return { licensed: true };
  if (q.amount < 50)
    throw new Error(
      "This demo quote is below the USD $0.50 card minimum. Add more resources or use resources already licensed. No hidden fee was added.",
    );
  const orderId = transaction(() => {
    const current = quote(id);
    if (current.hash !== q.hash)
      throw new Error("Page changed; request a new quote.");
    const existing = db()
      .prepare(
        "SELECT id,hash FROM app_orders WHERE session_id=? AND status='pending' LIMIT 1",
      )
      .get(id) as { id: string; hash: string } | undefined;
    if (existing) {
      if (existing.hash !== q.hash)
        throw new Error(
          "An unpaid checkout is open for another revision. Cancel it before creating a new quote.",
        );
      return existing.id;
    }
    const order = randomUUID();
    db()
      .prepare("INSERT INTO app_orders VALUES (?,?,?,?,?,?,?,?,?)")
      .run(
        order,
        id,
        q.revision,
        JSON.stringify(q),
        q.hash,
        q.amount,
        "pending",
        null,
        new Date().toISOString(),
      );
    return order;
  });
  const client = stripe();
  const cs = await client.checkout.sessions.create(
    {
      mode: "payment",
      allowed_payment_method_types: ["card"],
      client_reference_id: orderId,
      metadata: { orderId, manifestHash: q.hash },
      line_items: q.due.map((r) => ({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: r.cents,
          product_data: {
            name: `${r.id} — demo project licence`,
            description: `MIT upstream · fictional provider ${r.provider}`,
          },
        },
      })),
      success_url: `${origin}/?session=${id}&checkout=success`,
      cancel_url: `${origin}/?session=${id}&checkout=cancelled`,
    },
    { idempotencyKey: `recall-checkout-${orderId}` },
  );
  db()
    .prepare("UPDATE app_orders SET checkout_id=? WHERE id=?")
    .run(cs.id, orderId);
  return { url: cs.url };
}
export async function cancelCheckout(id: string) {
  const order = db()
    .prepare(
      "SELECT id,checkout_id FROM app_orders WHERE session_id=? AND status='pending'",
    )
    .get(id) as { id: string; checkout_id: string | null } | undefined;
  if (!order) return;
  if (!order.checkout_id)
    throw new Error(
      "Checkout creation is incomplete. Retry the same quote before cancelling.",
    );
  if (order.checkout_id) {
    const client = stripe();
    const cs = await client.checkout.sessions.retrieve(order.checkout_id);
    if (cs.payment_status === "paid") {
      fulfillPaid(cs);
      return;
    }
    if (cs.status === "open") await client.checkout.sessions.expire(cs.id);
  }
  db()
    .prepare(
      "UPDATE app_orders SET status='cancelled' WHERE id=? AND status='pending'",
    )
    .run(order.id);
}
type Order = {
  id: string;
  session_id: string;
  manifest: string;
  hash: string;
  amount: number;
  status: string;
  checkout_id: string | null;
};
export function fulfillPaid(
  cs: Pick<
    Stripe.Checkout.Session,
    | "id"
    | "metadata"
    | "payment_status"
    | "amount_total"
    | "currency"
    | "livemode"
  >,
) {
  if (cs.livemode || cs.payment_status !== "paid")
    throw new Error("Payment is not a successful test-mode payment");
  transaction(() => {
    const o = db()
      .prepare("SELECT * FROM app_orders WHERE id=?")
      .get(cs.metadata?.orderId ?? "") as Order | undefined;
    if (
      !o ||
      cs.metadata?.manifestHash !== o.hash ||
      cs.amount_total !== o.amount ||
      cs.currency !== "usd" ||
      (o.checkout_id && o.checkout_id !== cs.id)
    )
      throw new Error("Payment does not match trusted quote");
    if (o.status === "paid") return;
    if (o.status !== "pending") throw new Error("Order is not payable");
    const q = JSON.parse(o.manifest) as ReturnType<typeof quote>;
    // Only frozen resources are granted. A changed current page does not inherit a licence for new IDs.
    for (const r of q.due)
      db()
        .prepare("INSERT OR IGNORE INTO app_entitlements VALUES (?,?,?)")
        .run(o.session_id, resourceKey(r), o.id);
    const split = new Map<string, number>();
    // Fixture policy: 100% gross demo price is recorded as a creator liability; Stripe fees are platform cost.
    for (const r of q.due)
      split.set(r.provider, (split.get(r.provider) ?? 0) + r.cents);
    for (const [provider, cents] of split)
      db()
        .prepare(
          "INSERT OR IGNORE INTO app_allocations(order_id,provider,cents) VALUES (?,?,?)",
        )
        .run(o.id, provider, cents);
    db()
      .prepare("UPDATE app_orders SET status='paid',checkout_id=? WHERE id=?")
      .run(cs.id, o.id);
    event(o.session_id, "payment", {
      status: "paid",
      transferStatus: "not-transferred",
    });
  });
}
export async function handleWebhook(body: string, signature: string) {
  if (!process.env.STRIPE_WEBHOOK_SECRET)
    throw new Error("Webhook secret not configured");
  const client = stripe();
  const e = client.webhooks.constructEvent(
    body,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET,
  );
  if (db().prepare("SELECT id FROM app_stripe_events WHERE id=?").get(e.id))
    return;
  if (
    e.type === "checkout.session.completed" ||
    e.type === "checkout.session.async_payment_succeeded"
  ) {
    const cs = await client.checkout.sessions.retrieve(
      (e.data.object as Stripe.Checkout.Session).id,
    );
    if (cs.payment_status === "paid") fulfillPaid(cs);
  }
  // Paid demo entitlements are revoked on a refund/dispute; re-purchase needs a new quote.
  if (e.type === "charge.refunded" || e.type === "charge.dispute.created") {
    const charge =
      e.type === "charge.refunded"
        ? (e.data.object as Stripe.Charge)
        : await client.charges.retrieve(
            String((e.data.object as Stripe.Dispute).charge),
          );
    const sessions = await client.checkout.sessions.list({
      payment_intent: String(charge.payment_intent),
      limit: 10,
    });
    for (const cs of sessions.data)
      transaction(() => {
        const o = db()
          .prepare("SELECT id,session_id FROM app_orders WHERE checkout_id=?")
          .get(cs.id) as { id: string; session_id: string } | undefined;
        if (!o) return;
        db().prepare("DELETE FROM app_entitlements WHERE order_id=?").run(o.id);
        db()
          .prepare("UPDATE app_orders SET status='revoked' WHERE id=?")
          .run(o.id);
        db()
          .prepare(
            "UPDATE app_allocations SET status='revoked-not-transferred' WHERE order_id=?",
          )
          .run(o.id);
        event(o.session_id, "payment", { status: "revoked" });
      });
  }
  db()
    .prepare("INSERT OR IGNORE INTO app_stripe_events VALUES (?,?,?)")
    .run(e.id, e.type, new Date().toISOString());
}
export function assertLicensed(id: string) {
  const q = quote(id);
  if (!q.resources.length) throw new Error("Nothing to export.");
  if (q.due.length)
    throw new Error("Payment required for the current retained components.");
  return q;
}
export function certificate(id: string) {
  const q = assertLicensed(id);
  const file = path.join(privateRuntimeDir(), "licence-signing.key");
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32), { mode: 0o600, flag: "wx" });
  const payload = {
    sessionId: id,
    manifestHash: q.hash,
    resources: q.resources,
    domain: sessionRow(id).domain,
    scope: "demo-project-pinned-resource",
    issuedAt: new Date().toISOString(),
    notice:
      "MIT upstream permissions are unchanged. Fictional providers; allocations are not bank payouts.",
  };
  return {
    payload,
    signature: createHmac("sha256", readFileSync(file))
      .update(JSON.stringify(payload))
      .digest("hex"),
  };
}
export function registerDomain(id: string, value: string) {
  const domain = value.toLowerCase().trim().replace(/\.$/, "");
  if (
    !/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
      domain,
    )
  )
    throw new Error("Enter a hostname only, such as studio.example.com.");
  db()
    .prepare("UPDATE app_sessions SET domain=?,deployment=NULL WHERE id=?")
    .run(domain, id);
  event(id, "domain", { domain, mock: true });
  return { domain, status: "mock-verified", mock: true };
}
export function deploy(id: string, domain: string) {
  const q = assertLicensed(id);
  const s = sessionRow(id);
  if (!s.domain || domain !== s.domain)
    throw new Error("Domain is not registered for this project.");
  const result = JSON.stringify({
    domain,
    hash: q.hash,
    status: "simulated-live",
    mock: true,
    at: new Date().toISOString(),
  });
  db()
    .prepare("UPDATE app_sessions SET deployment=? WHERE id=?")
    .run(result, id);
  event(id, "deployment", { mock: true });
  return JSON.parse(result);
}
