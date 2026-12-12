import "server-only";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, copyFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { emptyPlan, type Plan, type WorkspaceSession } from "@/lib/contracts";

const globalDb = globalThis as typeof globalThis & {
  recallDb?: DatabaseSync;
  recallAiStateMigrated?: boolean;
};
function migrateAgentState(d: DatabaseSync) {
  if (globalDb.recallAiStateMigrated) return;
  const columns = d.prepare("PRAGMA table_info(app_sessions)").all();
  if (!columns.some((c) => c.name === "model"))
    d.exec(
      "ALTER TABLE app_sessions ADD COLUMN model TEXT NOT NULL DEFAULT 'azure'",
    );
  if (!columns.some((c) => c.name === "ai_messages"))
    d.exec("ALTER TABLE app_sessions ADD COLUMN ai_messages TEXT");
  // Preserve legacy pi_state/leaf columns in existing databases; never drop old history.
  globalDb.recallAiStateMigrated = true;
}
export function db() {
  if (globalDb.recallDb) {
    migrateAgentState(globalDb.recallDb);
    return globalDb.recallDb;
  }
  const file =
    process.env.DATABASE_PATH ||
    path.join(process.cwd(), "catalog/catalog.sqlite3");
  if (!existsSync(/* turbopackIgnore: true */ file))
    throw new Error(
      "Catalogue database missing. Run python3 scripts/catalog.py seed.",
    );
  if (!existsSync(file + ".before-app.bak"))
    copyFileSync(file, file + ".before-app.bak");
  const d = new DatabaseSync(file);
  d.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS app_sessions (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, updated TEXT NOT NULL, plan TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0, ai_messages TEXT, domain TEXT, deployment TEXT);
    CREATE TABLE IF NOT EXISTS app_runs (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES app_sessions(id), owner TEXT NOT NULL,
      status TEXT NOT NULL, started INTEGER NOT NULL, error TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS app_one_run ON app_runs(session_id) WHERE status='running';
    CREATE TABLE IF NOT EXISTS app_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL REFERENCES app_sessions(id), kind TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS app_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL REFERENCES app_sessions(id), role TEXT NOT NULL, text TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS app_revisions (
      session_id TEXT NOT NULL REFERENCES app_sessions(id), revision INTEGER NOT NULL, plan TEXT NOT NULL, PRIMARY KEY(session_id,revision));
    CREATE TABLE IF NOT EXISTS app_usage (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES app_sessions(id), run_id TEXT NOT NULL,
      provider TEXT NOT NULL, model TEXT NOT NULL, input INTEGER NOT NULL, output INTEGER NOT NULL,
      nano_usd INTEGER, rates TEXT NOT NULL, created TEXT NOT NULL, outcome TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS app_orders (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES app_sessions(id), revision INTEGER NOT NULL,
      manifest TEXT NOT NULL, hash TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL,
      checkout_id TEXT UNIQUE, created TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS app_one_pending_order ON app_orders(session_id) WHERE status='pending';
    CREATE TABLE IF NOT EXISTS app_entitlements (
      session_id TEXT NOT NULL REFERENCES app_sessions(id), resource TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES app_orders(id),
      PRIMARY KEY(session_id,resource));
    CREATE TABLE IF NOT EXISTS app_stripe_events (id TEXT PRIMARY KEY, type TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS app_allocations (
      order_id TEXT NOT NULL REFERENCES app_orders(id), provider TEXT NOT NULL, cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'demo-liability-not-transferred', PRIMARY KEY(order_id,provider));
    CREATE INDEX IF NOT EXISTS app_events_session ON app_events(session_id,id);
    CREATE INDEX IF NOT EXISTS app_messages_session ON app_messages(session_id,id);
    CREATE INDEX IF NOT EXISTS app_usage_session ON app_usage(session_id);
    PRAGMA user_version=1;`);
  migrateAgentState(d);
  globalDb.recallDb = d;
  return d;
}
export function transaction<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    d.exec("COMMIT");
    return result;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
export function event(id: string, kind: string, data: unknown) {
  db()
    .prepare("INSERT INTO app_events(session_id,kind,data) VALUES (?,?,?)")
    .run(id, kind, JSON.stringify(data));
}
export function message(id: string, role: string, text: string) {
  db()
    .prepare("INSERT INTO app_messages(session_id,role,text) VALUES (?,?,?)")
    .run(id, role, text);
  event(id, "message", { role, text });
}
export function createSession(title = "Untitled build") {
  const id = randomUUID();
  db()
    .prepare("INSERT INTO app_sessions(id,title,updated,plan) VALUES (?,?,?,?)")
    .run(id, title, new Date().toISOString(), JSON.stringify(emptyPlan));
  return id;
}
export function sessionRow(id: string) {
  const row = db().prepare("SELECT * FROM app_sessions WHERE id=?").get(id) as
    | {
        id: string;
        title: string;
        updated: string;
        plan: string;
        revision: number;
        model: WorkspaceSession["model"];
        ai_messages: string | null;
        domain: string | null;
        deployment: string | null;
      }
    | undefined;
  if (!row) throw new Error("Session not found");
  return row;
}
export function listSessions() {
  return db()
    .prepare("SELECT id,title,updated FROM app_sessions ORDER BY updated DESC")
    .all();
}
export function sessionView(id: string): WorkspaceSession {
  const s = sessionRow(id);
  return {
    model: s.model,
    eventCursor: Number(
      (
        db()
          .prepare(
            "SELECT COALESCE(MAX(id),0) cursor FROM app_events WHERE session_id=?",
          )
          .get(id) as { cursor: number }
      ).cursor,
    ),
    id,
    title: s.title,
    updated: s.updated,
    plan: JSON.parse(s.plan),
    revision: s.revision,
    running: !!db()
      .prepare(
        "SELECT id FROM app_runs WHERE session_id=? AND status='running'",
      )
      .get(id),
    messages: db()
      .prepare(
        "SELECT id,role,text FROM app_messages WHERE session_id=? ORDER BY id",
      )
      .all(id) as WorkspaceSession["messages"],
    usage: db()
      .prepare(
        "SELECT provider,COUNT(*) calls,SUM(input) input,SUM(output) output,COALESCE(SUM(nano_usd),0) nanoUsd,SUM(nano_usd IS NULL) unknown FROM app_usage WHERE session_id=? GROUP BY provider",
      )
      .all(id) as WorkspaceSession["usage"],
    domain: s.domain,
    deployment: s.deployment,
    licensed: (
      db()
        .prepare("SELECT resource FROM app_entitlements WHERE session_id=?")
        .all(id) as { resource: string }[]
    ).map((x) => x.resource),
    allocations: db()
      .prepare(
        "SELECT a.provider,SUM(a.cents) cents,a.status FROM app_allocations a JOIN app_orders o ON a.order_id=o.id WHERE o.session_id=? GROUP BY a.provider,a.status",
      )
      .all(id) as WorkspaceSession["allocations"],
  };
}
export function savePlan(id: string, plan: Plan) {
  return transaction(() => {
    const s = sessionRow(id),
      revision = s.revision + 1;
    db()
      .prepare(
        "UPDATE app_sessions SET plan=?,revision=?,title=?,updated=?,deployment=NULL WHERE id=?",
      )
      .run(
        JSON.stringify(plan),
        revision,
        plan.title,
        new Date().toISOString(),
        id,
      );
    db()
      .prepare("INSERT INTO app_revisions VALUES (?,?,?)")
      .run(id, revision, JSON.stringify(plan));
    event(id, "revision", { revision });
    return revision;
  });
}
export function privateRuntimeDir() {
  // Keep the historical key directory so existing signed export receipts stay valid.
  const dir = path.join(process.cwd(), ".runtime/pi");
  mkdirSync(dir, { recursive: true });
  return dir;
}
