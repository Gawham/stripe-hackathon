PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS providers (
 id TEXT PRIMARY KEY,
 display_name TEXT NOT NULL,
 is_test INTEGER NOT NULL DEFAULT 1 CHECK(is_test = 1)
);
CREATE TABLE IF NOT EXISTS packs (
 id TEXT PRIMARY KEY,
 provider_id TEXT NOT NULL REFERENCES providers(id),
 upstream_repo TEXT NOT NULL,
 upstream_author TEXT NOT NULL,
 commit_sha TEXT NOT NULL CHECK(length(commit_sha) = 40),
 license_spdx TEXT NOT NULL,
 license_path TEXT NOT NULL,
 package_json_path TEXT NOT NULL,
 downloaded_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS components (
 id TEXT PRIMARY KEY,
 pack_id TEXT NOT NULL REFERENCES packs(id),
 slug TEXT NOT NULL,
 name TEXT NOT NULL,
 description TEXT NOT NULL,
 category TEXT NOT NULL,
 framework TEXT NOT NULL DEFAULT 'react',
 source_path TEXT NOT NULL,
 upstream_path TEXT NOT NULL,
 source_url TEXT NOT NULL,
 sha256 TEXT NOT NULL CHECK(length(sha256) = 64),
 imports_json TEXT NOT NULL CHECK(json_valid(imports_json)),
 demo_price_cents INTEGER NOT NULL CHECK(demo_price_cents >= 0),
 currency TEXT NOT NULL DEFAULT 'usd',
 readiness TEXT NOT NULL DEFAULT 'stored-not-integrated',
 UNIQUE(pack_id, slug)
);
CREATE INDEX IF NOT EXISTS components_pack ON components(pack_id);
CREATE VIEW IF NOT EXISTS component_catalog AS
 SELECT c.*, p.provider_id, v.display_name AS provider_name, v.is_test,
 p.upstream_repo, p.upstream_author, p.commit_sha, p.license_spdx, p.license_path
 FROM components c JOIN packs p ON p.id = c.pack_id
 JOIN providers v ON v.id = p.provider_id;
