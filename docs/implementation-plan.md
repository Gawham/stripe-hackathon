# Component builder: implementation plan

## Runtime update — Vercel AI SDK

The current runtime replaces Pi with `ai@7.1.5`, `@ai-sdk/azure@4.0.142` and `@ai-sdk/google@4.0.139`. It uses `streamText`, Zod `tool` schemas, sequential tool execution, a 12-step limit and AbortController cancellation. The existing placement assembler, Jev ranking, SQLite/SSE UI, provider selector, usage ledger and Stripe gates are retained. Native AI SDK model messages are saved per completed step. Legacy visible conversations migrate on the next turn; raw Pi history stays archived in existing databases. The previous dependency and ambient-resource machinery are removed. No tests, builds or inference calls were run for this migration at the user's request.

Documentation: [streaming](https://ai-sdk.dev/docs/ai-sdk-core/generating-text), [tool loops](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling), [Azure](https://ai-sdk.dev/providers/ai-sdk-providers/azure), [Google](https://ai-sdk.dev/providers/ai-sdk-providers/google). Direct providers are used, not implicit AI Gateway model strings. AI SDK 7 uses `instructions`, `onStepEnd`, `result.stream` and `isStepCount` rather than older examples' API names.

## Historical plan (superseded where it names Pi)

Status: the local demo is now implemented. See `../README.md` for the verified scope, setup, tests and limitations. The architecture below retains the original planning record; proposed features such as actual Connect transfers, a 30-day payout scheduler, real deployment isolation and comparative benchmarks are NOT implemented. Pi/Azure placement, Jev ranking, persistent SQLite sessions, component adapters, real test Checkout/webhook entitlement, paid ZIP export and labelled mock domain/deployment flows are implemented.

## Confirmed requirements

- Existing Next.js app is the control plane; large central Next.js preview, compact right-hand agent/chat panel, collapsible session navigation on the left.
- Small Azure OpenAI model orchestrates through Pi SDK; Jev via Cloudflare ranks/evaluates catalogue candidates. Neither model owns payment decisions or executes arbitrary SQL.
- Preserve and reopen sessions, messages, component selections, preview revisions, usage and release state in the existing SQLite database.
- Separate Azure and Jev token/cost reporting, per request/run/session and total; USD and INR.
- Stripe test-mode collection; explicit mock domain verification/deployment checking. Do not present mocks as real DNS or internet-wide enforcement.
- Free experimentation; payment for final retained-resource export/platform release.

## What was inspected and verified

- Next.js 16.5.1, React 19.3.1, TypeScript, Tailwind 4; Node v24.18.0. App Router scaffold, no product implementation yet.
- `cacheComponents` is enabled: do not use unsupported `dynamic` route config overrides. User/session/database handlers must remain request-time and uncached.
- `python3 scripts/catalog.py verify`: passes, 30 components, three providers/packs.
- All catalogue resources are stored-not-integrated. Original source snapshots and licence notices must remain immutable. Only components exist, not complete templates.
- Copied existing OpenWhispr `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` to ignored `.env`, preserving Stripe keys; file permissions set to 0600. No explicit gateway ID found in that source configuration.
- Tiny real `typesafe/jev` request via `/accounts/{account}/ai/run` succeeded: 281 input tokens, 21 output tokens. Nested response is `result.result`; usage is returned inside model result. No private project content sent.
- Cloudflare catalogue documents Jev 1.13, 32k context, $0.042/million input tokens and free output. Do not assume direct TypeSafe's newer versions, image/Box support or limits apply to this route. Record response model and actual usage.
- Stripe test secret accepted. Read-only account response: country IN, type standard, charges_enabled=false, payouts_enabled=false. Test balance and connected-account listing accessible; listing empty. These checks do NOT establish that Checkout or transfers can complete.
- Stripe CLI 1.56.3 installed. No Stripe accounts, charges, Checkout Sessions, transfers, webhooks or sandbox environments created. No listener started: application webhook route does not exist yet.
- Baseline lint fails with six errors/two warnings in raw Motion Primitives sources. TypeScript fails because broad file inclusion also checks raw catalogue code with unresolved dependencies/aliases and React JSX compatibility issues. This is catalogue integration work, not evidence of a Next.js defect. Preserve originals; scope checks and validate adapted components separately.

## Proposed organization

Keep `app/` at the existing root; moving everything to `src/` is unnecessary.

- `app/(workspace)/` — workspace pages/layouts; session route `[sessionId]`.
- `app/api/sessions/` — create/list/get sessions, submit prompts, abort runs, event streaming.
- `app/api/catalog/` — bounded metadata search/inspection only.
- `app/api/releases/` — frozen quote, Checkout creation, gated export and mock deployment.
- `app/api/stripe/webhook/` — raw-body signature verification and durable event receipt.
- `components/workspace/` — shell, preview toolbar/frame, right agent panel, session switcher, cost display.
- `components/ui/` — control-plane UI, separate from marketplace source snapshots.
- `lib/server/db/` — server-only SQLite connection, migrations, transactional repositories.
- `lib/server/agent/` — Pi runtime, Azure model configuration, bounded tools, event mapping.
- `lib/server/jev/` — Cloudflare transport, response validation, relevance checks.
- `lib/server/catalog/` — fixed parameterized SQL and verified source resolver.
- `lib/server/assembly/` — allowlisted component adapters, prop schemas, deterministic plans/builds.
- `lib/server/billing/` — Stripe, quote/manifest hashing, entitlement, royalty allocation/outbox.
- `lib/server/domains/` — mock domain verification/release simulator, labelled everywhere.
- `lib/server/usage/` — immutable usage events, pricing snapshots, FX conversion.
- `lib/contracts/` — shared validated API/event/plan shapes, no secrets or DB imports.
- `catalog/` — existing DB and immutable source/provenance snapshots.
- `workspaces/` — future per-session artifacts, outside public; ignored when implemented.
- `tests/` — unit, integration, browser acceptance.

Use Node runtime for SQLite, Pi and Stripe. A long-lived Node process/local persistent disk is the initial deployment assumption, not ephemeral serverless storage. Pin SDK versions when implementation starts; do not depend on this machine's global Pi installation.

## Agent and retrieval

1. Azure/Pi interprets a brief into short retrieval needs.
2. Fixed SQL retrieves compact metadata; for a 30-item catalogue an optional bounded full-metadata fallback prevents keyword-only recall failures.
3. Jev batches narrow relevance/fit questions against metadata; include an applicability Noul when using Choice. Jev does not write code or run SQL.
4. Pi chooses stable IDs, supported composition, order and validated props; backend rejects invented IDs, unsupported props and budgets derived from untrusted prices.
5. Trusted assembler resolves hashes and pinned adapters, imports code and renders an allowlisted layout. Some brief-specific copy/layout composition is still needed: low-level buttons/cards are not finished sections.
6. Persist a revision and retained-resource manifest; update preview and tool-result UI.

Expose only search, inspect, place/update/remove and preview tools. Disable default shell/file/network tools and ambient resource/credential discovery for hosted sessions. Never send `.env`, broad filesystem contents or all component implementations to the model. Stripe/domain operations are explicit backend/user actions, not autonomous tool permissions.

Review/import a small useful subset first; resolve actual dependencies such as motion, Radix, class utilities, styles and aliases, then expand coverage. Do not execute downloaded scripts or install whole upstream manifests automatically.

## Session persistence

Add namespaced application tables in `catalog/catalog.sqlite3` without changing catalogue contracts: `app_sessions`, `app_agent_entries`, `app_events`, `app_runs`, `app_revisions`, `app_placements`, `app_usage`, `app_price_versions`, `app_fx_rates`, `app_quotes`, `app_orders`, `app_entitlements`, `app_stripe_events`, `app_creator_allocations`, `app_transfer_jobs`, `app_domains`, `app_deployments`.

- Back up DB before migrations; foreign keys, WAL, busy timeout, explicit transactions and schema versions.
- Store Pi's complete versioned session header/entries, active leaf and compaction/branch metadata, not just rendered chat. Installed SDK supports `SessionManager.inMemory(cwd, options, entries)` for restoration; verify pinned version before use. Do not mutate `agent.state.messages` to restore persisted context.
- SQLite is durable authority. Persist finalized state/events during the run, not only at end; reconcile runtime state after each mutation with atomic revision writes.
- One active run per session, server-enforced, with queue/abort semantics. Independent session artifacts prevent one session overwriting another.
- Events have monotonic IDs, allowing SSE reconnect/replay. Browser disconnect does not erase a run. Interrupted runs after process restart are marked interrupted, never assumed safe to replay blindly.
- Restore revision and manifest alongside transcript. Active Pi runtimes may be evicted/recreated; rebind subscriptions on runtime replacement and dispose old runtimes.
- Separate app session IDs from Stripe Checkout Session IDs.
- Initial local single-user mode; authentication, ownership and authorization required before external exposure. Session ID secrecy alone is not authorization.

## Preview boundary

Prefer a separate preview process/origin in a sandboxed iframe with restricted messaging, no control-plane secrets/cookies and CSP. Use only reviewed static adapters and constrained props initially, not arbitrary model-written executables. Preview origins and storage must be session/revision-aware. Private preview is not production deployment.

A local child process is not a secure untrusted-code sandbox. If arbitrary source editing/builds are later allowed, use real isolation, resource/egress controls and export/output controls before claiming source containment. Browser-delivered JS remains inspectable; the demo cannot guarantee copy prevention.

## Costs and INR

Persist one usage record per provider request/attempt: request/run/session IDs, provider, model/deployment/version, input/output/cached/reasoning token categories as available, duration, outcome, rate snapshot, measured/estimated cost status, and gateway identifiers when returned. Avoid counting reasoning tokens twice if included in output. Record retries and tool-nested Jev calls without duplicating them in aggregate totals.

- Azure pricing must match actual deployed model, region and billing arrangement; request those details before setting rates. Pi defaults are not evidence of Azure invoice prices.
- Jev rate starts from the verified Cloudflare catalogue; record cached/billable semantics rather than assuming every response is charged identically. Disable caching during reproducible benchmark tests.
- Use fixed-precision sub-cent monetary storage (not cents for inference); round only for display. Zero-looking display must not erase tiny accumulated costs.
- USD is accounting basis; INR is a display conversion using a dated, sourced FX snapshot. Until a rate is supplied/configured, show INR unavailable, not a made-up live rate.
- Display Azure, Jev, combined inference and component licence/demo fees separately. Do not conflate platform spend with buyer Checkout charges.
- Provider invoices remain authoritative; request-based calculations are estimates unless the provider returns billed amounts. Unknown usage/rates must not silently become zero.

## Stripe scope

Core: one-time hosted Checkout for immutable final manifest, verified webhooks, idempotent entitlement and gated release. Retained components only; purchases already covered under the agreed project licence are not recharged. Quote contents and prices come from trusted SQL; edits invalidate/revalidate quotes. Match paid currency/amount/order/manifest; a browser success redirect is not payment proof. Handle paid/free cases explicitly and respect Stripe's minimum charge for currency/account; do not silently inflate low-cent quotes.

Use unique constraints for events/order fulfilment and Stripe idempotency keys for outbound mutations. Persist webhook receipt and enqueue work durably; do not hold a DB transaction across a network call. Failed transfers remain pending/failed and reconcile through retry jobs.

Connect is conditional: official separate-charges-and-transfers support list excludes IN. Need an eligible sandbox/platform configuration from Stripe before promising real multi-creator transfers. Do not create a misleading foreign entity/account or replace existing keys automatically. Connect listing access alone does not prove funds-flow eligibility.

Where eligible: use payment/charge references and deterministic splits; transfer groups are correlation only, `source_transaction` controls charge-linked fund availability. Collection, transfer and bank payout are separate. Refunds do not automatically reverse prior transfers.

Thirty-day release is policy: platform-controlled payout settings, scheduler, account/country limits and available funds must be tested. It is not escrow and does not eliminate later chargebacks. Simulated elapsed time must be labelled.

No wallet, stablecoins, Radar reserves or duplicate metered collection for the same licence purchase. Billing Meters may later represent real separately billable platform-service usage, but aren't needed to double-charge component retrieval.

Domain verification/deployment status will be an explicit mock state machine. Paid entitlement and normalized registered-domain checks can be real server-side rules even when network verification/deployment are simulated. Do not fetch arbitrary user-supplied domains; real DNS/HTTP verification later requires SSRF protections and ownership proof.

MIT fixtures retain upstream notices and permissions. Fictional providers/prices demonstrate accounting, not exclusive licences or actual author royalties. A commercial catalogue needs real creator agreements; mocked domain checks cannot revoke MIT rights.

## Implementation order and acceptance

1. Baseline scopes + DB migrations + isolated workspace UI/session restoration.
2. Catalogue adapters + deterministic revision preview; build/type/lint tests.
3. Azure Pi chat/tool streaming + Jev ranking + full usage instrumentation.
4. Frozen quote + real test Checkout/webhooks + server-gated export.
5. Mock registered domains/deployment, conspicuously labelled.
6. Eligible Connect proof and transfers; otherwise explicitly show pending/simulated creator settlement, not fake Stripe success.
7. Measured full-code vs placement benchmark: all calls/retries, costs, elapsed time, build and comparable output quality.

Acceptance: session A survives new session B and process restart; no cross-session data/artifact leakage; unpaid/failed/stale-manifest release rejected; duplicate/concurrent webhooks don't duplicate entitlement/transfers; discarded components excluded; existing licences reused; unsupported domains blocked in controlled release; retry errors visible; usage totals reconcile and preserve tiny costs. Originals/hashes/licences unchanged.

## Needed before model implementation

- `AZURE_OPENAI_API_KEY`, resource endpoint/base URL, deployment name, actual model/version and region; API version if deployment requires it.
- Azure input/output/cached rates or permission to verify corresponding pricing.
- INR FX policy/rate (manual dated snapshot is sufficient for demo).
- Eligible Stripe sandbox decision for multi-seller flow; current IN test key retained.
- Licence scope (propose project + pinned component version, build/domain revalidation) and platform/creator split policy.

Do not paste credentials into planning docs or commit them. Add secrets directly to `.env` or use a secret manager. Webhook signing secret will be captured privately from `stripe listen` after the handler exists. No listener is useful before then.

## Documentation reviewed

- Installed Next.js guides: `node_modules/next/dist/docs/app/getting-started/project-structure.md`, `route-handlers.md`.
- Pi SDK: https://docs.pi.dev/latest/sdk ; installed SDK session declarations/examples and Azure provider guide.
- SQL-RAG: `../../plan/wiki/synthesis/sql-rag-component-catalog.md` (from this file).
- Jev gateway model/schema/pricing: https://developers.cloudflare.com/ai/models/typesafe/jev/
- Gateway transport/auth: https://developers.cloudflare.com/ai-gateway/usage/rest-api/
- Checkout fulfilment/signatures: https://docs.stripe.com/checkout/fulfillment?ui=full-page
- Multi-party funds flow: https://docs.stripe.com/connect/separate-charges-and-transfers
- Manual bank payouts: https://docs.stripe.com/connect/manual-payouts

These are planning references, not proof of account-level production eligibility.
