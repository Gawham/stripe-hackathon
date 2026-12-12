# Recall

A local component-placement studio: **Vercel AI SDK + Azure OpenAI/Gemini**, targeted **Jev** ranking through Cloudflare, a deterministic Next.js renderer, SQLite sessions and Stripe test-mode pay-to-export.

## Run

Requires **Node 24+**, Python 3, and npm. The app uses Node's built-in SQLite, local persistent disk and a single long-lived server. It is not an ephemeral/serverless deployment.

```sh
npm install
# Only if .env is absent: copy .env.example to .env and fill it locally.
# Only if catalogue DB/sources are absent:
python3 scripts/catalog.py seed
npm run dev
```

Open **http://127.0.0.1:3000**. Keep the host consistent: another process can bind `localhost`/IPv6 independently. Dev/start scripts bind to loopback. API and preview routes reject non-loopback hosts; mutations reject cross-origin requests. This is **not authentication**. Do not expose this demo through a public tunnel or shared host without adding user authentication, authorization, rate limits and per-user ownership checks.

### Model configuration

Use `.env.example` as the variable reference. Azure needs a key, endpoint and deployment. Vercel AI SDK Core runs the bounded tool loop using `streamText`, Zod-backed `tool` definitions and `isStepCount(12)`. Direct Azure and Google providers use your existing keys; Vercel AI Gateway is not required. Only `inspect_catalog`, `search_components` and `apply_plan` are allowed. No shell, write/read, ambient skills, MCP, extension or project-context discovery is exposed to the model.

- **AI SDK/Azure or Gemini:** interprets requests and produces component IDs, ordering, plain text and bounded props.
- **Jev:** optionally reranks catalogue metadata using one batched Noul request. `inspect_catalog` is a cheaper exact/local alternative. A failed Jev call is not labelled as semantic success.
- **Assembler:** imports existing pinned sources and wraps them in reviewed, fixed adapter templates. It does not regenerate component implementations or execute model-produced code.

21/30 components have adapters. The other nine remain browsable but disabled for placement. Source snapshots, URLs, hashes, and licences are preserved in `catalog/`. `npm run catalog:integrate` reproduces adapter copies (the only source edit is the shadcn `cn` utility import). Adapter copies have provenance and MIT notices in `components/catalog/`.

### Choose the agent model

The chat composer's **Agent model** dropdown offers your Azure deployment and **Gemini 2.5 Flash-Lite**. Both run through Vercel AI SDK with the same restricted placement tools; Jev remains the optional ranking helper. Add `GEMINI_API_KEY` to `.env` to enable Gemini. The chosen model is persisted with the session when a run starts; existing sessions default to Azure, and conversation history is retained when switching.

Usage is recorded separately as Azure, Gemini and Jev. Gemini defaults to standard paid text list-price estimates ($0.10/M input, $0.40/M output, $0.01/M cached input), with optional `GEMINI_*_USD_PER_MILLION` overrides. These are estimates, not proof that a free-tier request was billed.

### Stripe

In another terminal:

```sh
npm run stripe:listen
```

This uses the existing test key, retrieves the CLI webhook secret **without displaying it**, stores it in `.env` with mode 0600, and forwards signed events to `/api/stripe/webhook`. Next dev reloads environment changes; restart production after updating `.env`. Keep the CLI running while testing. Stripe CLI must be installed (`brew install stripe/stripe-cli/stripe` on this machine).

1. Create a project with several components. The USD card minimum is $0.50; no hidden surcharge is added for smaller quotes.
2. Click **Ship project** to see the server-calculated retained-resource quote.
3. Pay on Stripe's real sandbox Checkout with test card `4242 4242 4242 4242`, a future expiry, any CVC and test billing details.
4. A verified webhook retrieves the Checkout Session and checks test mode, paid status, amount, currency, order ID, manifest hash and Checkout ID before granting entitlements.
5. Download the licensed source ZIP. It contains only selected upstream implementations, their adapter cases, fixed composition renderer, original MIT notices, project JSON and a signed demo receipt. `npm install && npm run build` works inside the export.

Replayed/concurrent payment callbacks cannot duplicate licence grants or allocations. Pending orders are reused; cancel outstanding unpaid Checkout before paying for a changed quote. A paid old revision licences only its frozen resource versions, not newly added components. Browser redirects alone never unlock exports. Refund/dispute events conservatively revoke that order's demo entitlements and allocations; the demo is not an accounting/compliance system.

**Creator royalties:** the app records 100% of gross demo component prices as fictional creator liabilities; the platform bears hypothetical processing fees. **It does not send Connect transfers or bank payouts.** The available account is Indian, and multi-creator separate charges/transfers require an eligible sandbox/platform configuration. A 30-day payout scheduler and actual Connect settlement are not implemented or represented as working. The allocation UI explicitly says `demo-liability-not-transferred`.

**Licensing caveat:** these resources are MIT upstream projects. Maya Chen, Alex Rivera and Sam Patel are fictional fixture providers—not their real authors. Demo prices/receipts do not create exclusive rights, revoke MIT permissions or prove actual royalty agreements.

### Domains and previews

Registered-domain checks and deployment status are **explicitly mocked**. Register a hostname in Ship project, then simulate a deployment after payment. No DNS ownership lookup, public hosting or internet-wide copying detection happens. A changed build invalidates the displayed deployment state.

The preview is a separate iframe URL, but **shares the local Next.js origin** and uses only allowlisted components and escaped plain-text props. It is not an untrusted-code sandbox or a source-copy-prevention mechanism. Preview JS is inspectable. Arbitrary generated code, user uploads, external egress and real deployment are deliberately outside this implementation.

### Sessions and costs

The same `catalog/catalog.sqlite3` holds namespaced application tables, native AI SDK `ModelMessage` history (including tool calls/results), visible messages, durable SSE events, revisions, usage, frozen orders, entitlements and allocations. Each completed model step persists its native response messages and per-step usage transactionally. The server consumes the model stream independently of browser SSE connections. Existing Pi-era sessions are upgraded on their next prompt using their visible user/assistant conversation and authoritative current layout; legacy raw Pi entries/leaf metadata stay untouched in existing databases, but are not replayed as native AI SDK tool history. Session switching/reload preserves composition and conversation; old work is not overwritten. One run per session; Stop aborts it; time/turn limits bound the loop. Interrupted runs are marked interrupted after restart rather than replayed automatically.

The catalogue DB becomes private mutable application data and is gitignored. A pre-application `.before-app.bak` is created before migration. Back up a running database using SQLite's backup API (not a raw file copy while WAL writes are active). Keep the `.runtime/pi/licence-signing.key` private and backed up if receipt signatures must remain verifiable.

Usage is segmented into Azure and Jev, per session plus a known-cost subtotal across saved builds. Costs are stored in integer nano-USD, with per-request rate/FX snapshots; token counts are retained when rates are unknown. Missing prices are **not** treated as free. Jev's documented gateway input rate is $0.042/M tokens; output is free, with caching disabled. Configure actual Azure input/output/cached rates for your model/region. Historical unpriced rows are not silently repriced. INR is a display conversion using the configured dated FX rate; no live rate is invented. Provider invoices are authoritative. No token-savings benchmark is claimed.

## Organization

```text
app/                         Next.js routes, workspace, preview and webhook
components/workspace/        Studio shell, chat, catalogue, release and cost panels
components/preview/          Fixed composition renderer and adapter dispatch
components/catalog/          Pinned upstream copies + original MIT notices
lib/contracts.ts             Validated plan/data contracts
lib/component-definitions.ts Trusted JSX adapter templates (not model output)
lib/server/                  SQLite, AI SDK tool loop, Jev, costs, Stripe, ZIP export
catalog/                     Immutable downloaded sources + private SQLite database
scripts/                     Catalogue seed/verify/integration and webhook helper
tests/                       Core invariants and browser acceptance tests
docs/implementation-plan.md   Original architecture plan, with implementation status
```

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium  # first browser run only
npm run test:e2e                 # isolated SQLite copy, production server on :3100
python3 scripts/catalog.py verify
```

Raw upstream files are excluded from app lint/TypeScript scopes; adapter copies are typechecked. Upstream copies are excluded from application-style lint rules to avoid rewriting third-party code to satisfy local opinions. The code written for the application is linted normally.

## Historical verification before the AI SDK migration

The results below describe the earlier Pi-based implementation. The Vercel AI SDK replacement has **not been tested or built**, as requested. No model inference calls were made for the migration.

- Azure/Pi built a seven-placement page using a real Jev call and deterministic plan application.
- Real sandbox Checkout payment for $0.86 completed; the signed CLI-forwarded webhook granted five unique resource entitlements and recorded $0.50/$0.36 fixture creator liabilities. **No real money moved and no creator transfer occurred.**
- The paid exported project built successfully as a standalone Next.js app.
- Nine core invariant tests and four browser acceptance tests passed, including session isolation/reload, catalogue placement, unpaid-release blocking, invalid plans, unsigned webhooks, same-origin validation and mobile layout.
- Production build, typecheck, lint and catalogue integrity verification passed.

Remaining work: real deployment isolation/authentication, commercial creator agreements, eligible Connect settlement and payout policy, production account compliance, pricing/FX configuration, richer compositions/adapters and measured comparative benchmarks.
