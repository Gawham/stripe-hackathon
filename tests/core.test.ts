import { test, after } from "node:test";
import assert from "node:assert/strict";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import {
  planSchema,
  emptyPlan,
  supportedIds,
  type Plan,
} from "../lib/contracts";
const temp = mkdtempSync(path.join(tmpdir(), "recall-tests-"));
process.env.DATABASE_PATH = path.join(temp, "catalog.sqlite3");
copyFileSync(
  existsSync("catalog/catalog.sqlite3.before-app.bak")
    ? "catalog/catalog.sqlite3.before-app.bak"
    : "catalog/catalog.sqlite3",
  process.env.DATABASE_PATH,
);
import { db, createSession, savePlan, sessionView } from "../lib/server/db";
import {
  quote,
  fulfillPaid,
  assertLicensed,
  registerDomain,
  deploy,
} from "../lib/server/billing";
import { exportProject } from "../lib/server/export";
import { recordUsage } from "../lib/server/usage";
import { catalog } from "../lib/server/catalog";
function plan(ids: string[]): Plan {
  return planSchema.parse({
    ...emptyPlan,
    title: "Test project",
    placements: ids.map((componentId, i) => ({
      key: "p" + i,
      componentId,
      region: "features",
      text: "Example",
      description: "Test copy",
      value: 25,
    })),
  });
}
function paid(id: string) {
  const q = quote(id),
    order = "order_" + crypto.randomUUID();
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
      "cs_" + order,
      new Date().toISOString(),
    );
  return {
    id: "cs_" + order,
    metadata: { orderId: order, manifestHash: q.hash },
    payment_status: "paid" as const,
    amount_total: q.amount,
    currency: "usd",
    livemode: false,
  };
}
after(() => {
  db().close();
  rmSync(temp, { recursive: true, force: true });
});
test("catalogue is intact and integrated set is explicit", () => {
  assert.equal(catalog().length, 30);
  assert.equal(catalog().filter((c) => c.supported).length, 21);
  assert.equal(supportedIds.length, 21);
});
test("placement contract rejects invented IDs and duplicate keys", () => {
  assert.throws(() => plan(["made-up/component"]));
  const p = plan(["shadcn-ui/card"]);
  assert.throws(() =>
    planSchema.parse({ ...p, placements: [p.placements[0], p.placements[0]] }),
  );
});
test("sessions keep independent revisions and discarded components are not quoted", () => {
  const a = createSession("A"),
    b = createSession("B");
  savePlan(a, plan(["shadcn-ui/card", "shadcn-ui/button"]));
  savePlan(b, plan(["magicui/aurora-text"]));
  savePlan(a, plan(["shadcn-ui/card"]));
  assert.equal(quote(a).amount, 12);
  assert.equal(sessionView(a).revision, 2);
  assert.equal(sessionView(b).revision, 1);
  assert.equal(quote(b).amount, 25);
});
test("unpaid export and deployment are rejected", () => {
  const id = createSession();
  savePlan(id, plan(["shadcn-ui/card"]));
  registerDomain(id, "demo.example.com");
  assert.throws(() => exportProject(id), /Payment required/);
  assert.throws(() => deploy(id, "demo.example.com"), /Payment required/);
});
test("verified payment fulfils once and only frozen resources are licensed", () => {
  const id = createSession();
  savePlan(id, plan(["shadcn-ui/card", "shadcn-ui/button"]));
  const cs = paid(id);
  assert.throws(() => fulfillPaid({ ...cs, amount_total: 999 }));
  assert.throws(() => fulfillPaid({ ...cs, livemode: true }));
  fulfillPaid(cs);
  fulfillPaid(cs);
  assert.equal(quote(id).amount, 0);
  assert.equal(sessionView(id).allocations.length, 1);
  assert.equal(sessionView(id).allocations[0].cents, 24);
  savePlan(id, plan(["shadcn-ui/card", "magicui/aurora-text"]));
  assert.equal(quote(id).amount, 25);
  assert.throws(() => assertLicensed(id));
});
test("a second session cannot reuse first session licences", () => {
  const a = createSession(),
    b = createSession();
  savePlan(a, plan(["shadcn-ui/card"]));
  savePlan(b, plan(["shadcn-ui/card"]));
  fulfillPaid(paid(a));
  assert.equal(quote(a).amount, 0);
  assert.equal(quote(b).amount, 12);
});
test("registered domains are bounded mock hostnames, not URLs", () => {
  const id = createSession();
  savePlan(id, plan(["shadcn-ui/card"]));
  fulfillPaid(paid(id));
  assert.throws(() => registerDomain(id, "https://example.com/private"));
  assert.throws(() => registerDomain(id, "127.0.0.1"));
  registerDomain(id, "Demo.Example.com");
  assert.throws(() => deploy(id, "elsewhere.example.com"));
  assert.equal(deploy(id, "demo.example.com").mock, true);
});
test("micro-costs accumulate and missing rates remain unknown", () => {
  const id = createSession();
  delete process.env.AZURE_INPUT_USD_PER_MILLION;
  delete process.env.AZURE_OUTPUT_USD_PER_MILLION;
  recordUsage(id, "r", "jev", "typesafe/jev", 281, 21);
  recordUsage(id, "r", "azure", "test", 20, 10);
  const usage = sessionView(id).usage;
  assert.equal(usage.find((u) => u.provider === "jev")?.nanoUsd, 11802);
  assert.equal(usage.find((u) => u.provider === "azure")?.unknown, 1);
});
test("export contains selected source, original notices and deterministic composition only", () => {
  const id = createSession();
  savePlan(id, plan(["shadcn-ui/card"]));
  fulfillPaid(paid(id));
  const files = unzipSync(exportProject(id));
  assert.ok(files["components/catalog/shadcn-ui/card.tsx"]);
  assert.ok(files["licenses/shadcn-ui.txt"]);
  assert.ok(files["recall-licence.json"]);
  assert.ok(!files["components/catalog/magicui/aurora-text.tsx"]);
  assert.ok(
    !strFromU8(files["components/preview/catalog-renderers.tsx"]).includes(
      "aurora-text",
    ),
  );
  const out = path.resolve(".runtime/export-smoke");
  for (const [name, data] of Object.entries(files)) {
    const file = path.join(out, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
});
