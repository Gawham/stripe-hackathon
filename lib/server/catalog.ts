import "server-only";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { db } from "./db";
import { supportedIds, type CatalogItem, type Plan } from "@/lib/contracts";
export function catalog(query = ""): CatalogItem[] {
  const q = `%${query.slice(0, 200).replace(/[\\%_]/g, "\\$&")}%`;
  const rows = db()
    .prepare(
      `SELECT id,name,description,category,provider_name,provider_id,demo_price_cents,currency,sha256,commit_sha,source_url,license_spdx,upstream_author
    FROM component_catalog WHERE name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' ORDER BY id LIMIT 30`,
    )
    .all(q, q, q);
  return rows.map((r) => ({
    ...r,
    supported: (supportedIds as readonly string[]).includes(String(r.id)),
  })) as CatalogItem[];
}
export function componentSummary(c: CatalogItem) {
  return {
    id: c.id,
    name: c.name,
    category: c.category,
    provider: c.provider_name,
    priceCents: c.demo_price_cents,
  };
}
export function resource(id: string) {
  const r = db()
    .prepare("SELECT * FROM component_catalog WHERE id=?")
    .get(id) as
    (CatalogItem & { source_path: string; license_path: string }) | undefined;
  if (!r || !(supportedIds as readonly string[]).includes(id))
    throw new Error("Component is not integrated: " + id);
  return r;
}
export function source(id: string) {
  const r = resource(id);
  const root = realpathSync(path.join(process.cwd(), "catalog/sources"));
  const file = realpathSync(path.join(process.cwd(), "catalog", r.source_path));
  if (!file.startsWith(root + path.sep)) throw new Error("Invalid source path");
  const bytes = readFileSync(file);
  if (createHash("sha256").update(bytes).digest("hex") !== r.sha256)
    throw new Error("Component integrity mismatch");
  return bytes;
}
export function manifest(plan: Plan) {
  return [...new Set(plan.placements.map((p) => p.componentId))]
    .sort()
    .map((id) => {
      const r = resource(id);
      source(id);
      return {
        id: r.id,
        version: r.sha256,
        provider: r.provider_name,
        cents: r.demo_price_cents,
        license: r.license_spdx,
        url: r.source_url,
      };
    });
}
export function resourceKey(r: { id: string; version: string }) {
  return `${r.id}@${r.version}`;
}
