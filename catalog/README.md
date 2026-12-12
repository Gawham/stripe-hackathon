# Local component catalogue

SQLite database: `catalog/catalog.sqlite3`. No third-party Python packages required.

From `stripe-insdr/`:

```sh
python3 scripts/catalog.py search button
python3 scripts/catalog.py search animation
python3 scripts/catalog.py verify
python3 scripts/catalog.py seed  # download pinned sources again; duplicate-safe
```

## Seed data

| Fictional test provider | Real upstream pack | Components | Demo price each |
| --- | --- | --- | --- |
| Maya Chen | shadcn-ui/ui | 10 | $0.12 |
| Alex Rivera | magicuidesign/magicui | 10 | $0.25 |
| Sam Patel | ibelick/motion-primitives | 10 | $0.18 |

All three are MIT-licensed upstream packs. Test names and prices are demo fixtures, not upstream authorship, commercial agreements, or actual royalty entitlements. Preserve the downloaded licence notices. Nothing here supersedes the upstream MIT permissions; these fixtures cannot establish an exclusive paid licence for freely available code.

Sources are stored under `sources/<pack>/<commit>/<upstream-path>`. Each pack includes its original licence, package manifest, and utility source. Database rows retain exact commit, upstream path, source URL, imports, and SHA-256. Imports are extracted specifiers, not a fully resolved dependency graph. Sources were downloaded but not executed.

These are **components**, not full page templates. Status is `stored-not-integrated`: aliases, dependencies, styling, and compatibility must be resolved and tested before assembly. No upstream npm dependencies were installed and no Next.js application code was changed.

## Tables

- `providers`: three fictional test identities.
- `packs`: real upstream provenance and licence paths, connected to test providers.
- `components`: stable IDs, category, source location, hash, import metadata, and demo price in integer cents.
- `component_catalog`: joined read view for agent queries.

The SQLite file is materialised and ready to query. `schema.sql` and `scripts/catalog.py` reproduce it. Keep source files and the SQLite snapshot together. No payments, private code, or secrets are stored here.

SQL-RAG integration guide: `../../plan/wiki/synthesis/sql-rag-component-catalog.md`.
