"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  Component,
  Download,
  Globe,
  LayoutTemplate,
  Loader2,
  MessageSquare,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type {
  CatalogItem,
  AgentModel,
  Configuration,
  SessionSummary,
  WorkspaceSession,
  Usage,
} from "@/lib/contracts";

type Boot = {
  sessions: SessionSummary[];
  configuration: Configuration;
  catalog: CatalogItem[];
  lifetimeUsage: Usage[];
};
type Quote = {
  amount: number;
  hash: string;
  due: { id: string; cents: number; provider: string }[];
  resources: { id: string; cents: number; provider: string }[];
};
async function api<T>(path = "", body?: unknown): Promise<T> {
  const response = await fetch(`/api/workspace${path}`, {
    method: body === undefined ? "GET" : "POST",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const data = await response.json();
  if (!response.ok || data.error)
    throw new Error(data.error ?? "Request failed");
  return data;
}
const usd = (n: number) => `$${n.toFixed(n > 0 && n < 0.01 ? 6 : 4)}`;
export function Workspace() {
  const [boot, setBoot] = useState<Boot | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [session, setSession] = useState<WorkspaceSession | null>(null);
  const [agentModel, setAgentModel] = useState<AgentModel>("azure");
  const [prompt, setPrompt] = useState(""),
    [error, setError] = useState(""),
    [stream, setStream] = useState(""),
    [tools, setTools] = useState<{ name: string; status: string }[]>([]);
  const [panel, setPanel] = useState<"catalog" | "release" | "usage" | null>(
      null,
    ),
    [query, setQuery] = useState(""),
    [mobile, setMobile] = useState(false),
    [quote, setQuote] = useState<Quote | null>(null),
    [domain, setDomain] = useState(""),
    [working, setWorking] = useState(false),
    [frameKey, setFrameKey] = useState(0);
  const end = useRef<HTMLDivElement>(null),
    selection = useRef<string | null>(null);
  const refresh = useCallback(async (id: string) => {
    const data = await api<WorkspaceSession>(`/${id}`);
    if (selection.current === id) setSession(data);
    return data;
  }, []);
  const select = useCallback((id: string) => {
    selection.current = id;
    setSelected(id);
    setSession(null);
    setStream("");
    setTools([]);
    setPanel(null);
    history.replaceState(null, "", `?session=${id}`);
  }, []);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api<Boot>();
        if (cancelled) return;
        setBoot(data);
        const requested = new URLSearchParams(location.search).get("session");
        const id =
          data.sessions.find((s) => s.id === requested)?.id ??
          data.sessions[0]?.id ??
          (await api<{ id: string }>("", {})).id;
        if (!cancelled) select(id);
      } catch (e) {
        if (!cancelled) setError(String(e instanceof Error ? e.message : e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [select]);
  useEffect(() => {
    if (!selected) return;
    let stopped = false;
    let es: EventSource | undefined;
    (async () => {
      try {
        const data = await refresh(selected);
        if (stopped) return;
        setDomain(data.domain ?? "");
        setAgentModel(data.model ?? "azure");
        es = new EventSource(
          `/api/workspace/${selected}/events?after=${data.eventCursor ?? 0}`,
        );
        es.onmessage = (e) => {
          if (stopped) return;
          const payload = JSON.parse(e.data);
          if (payload.kind === "delta") setStream((t) => t + payload.data.text);
          if (payload.kind === "tool")
            setTools((t) =>
              [
                ...t.filter((x) => x.name !== payload.data.name),
                payload.data,
              ].slice(-5),
            );
          if (payload.kind === "notice") setError(payload.data.text);
          if (
            [
              "message",
              "revision",
              "settled",
              "usage",
              "payment",
              "deployment",
            ].includes(payload.kind)
          ) {
            if (payload.kind === "message" || payload.kind === "settled")
              setStream("");
            void refresh(selected).catch(() => {});
            if (payload.kind === "revision" || payload.kind === "usage")
              void api<Boot>()
                .then(setBoot)
                .catch(() => {});
          }
        };
      } catch (e) {
        if (!stopped)
          setError(e instanceof Error ? e.message : "Could not load session");
      }
    })();
    return () => {
      stopped = true;
      es?.close();
    };
  }, [selected, refresh]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages.length, stream]);
  async function action(fn: () => Promise<void>) {
    setError("");
    setWorking(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operation failed");
    } finally {
      setWorking(false);
    }
  }
  async function newSession() {
    await action(async () => {
      const { id } = await api<{ id: string }>("", {});
      setBoot(await api<Boot>());
      select(id);
    });
  }
  async function send(value = prompt) {
    if (!selected || !value.trim()) return;
    await action(async () => {
      await api(`/${selected}/prompt`, { prompt: value, model: agentModel });
      setPrompt("");
      await refresh(selected);
    });
  }
  async function showRelease() {
    if (!selected) return;
    setPanel("release");
    await action(async () => setQuote(await api<Quote>(`/${selected}/quote`)));
  }
  async function add(c: CatalogItem) {
    if (!session || !selected) return;
    await action(async () => {
      const plan = {
        ...session.plan,
        placements: [
          ...session.plan.placements,
          {
            key: `p_${Date.now()}`,
            componentId: c.id,
            region: c.category === "interface" ? "features" : "hero",
            text: c.name,
            description: "Make it yours with the placement agent.",
            value: 75,
          },
        ],
      };
      await api(`/${selected}/plan`, plan);
      await refresh(selected);
    });
  }
  const config = boot?.configuration;
  const costs = session?.usage ?? [];
  const total = costs.reduce((n, u) => n + u.nanoUsd / 1e9, 0),
    unknown = costs.some((u) => u.unknown > 0);
  const selectedResources = [
    ...new Set(session?.plan.placements.map((p) => p.componentId) ?? []),
  ];
  const licenceCents = selectedResources.reduce(
    (n, id) =>
      n + (boot?.catalog.find((c) => c.id === id)?.demo_price_cents ?? 0),
    0,
  );
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Link className="wordmark" href="/">
          <span className="logo-mark">r</span>recall
          <span className="beta">LAB</span>
        </Link>
        <button className="new-session" onClick={newSession} disabled={working}>
          <Plus size={16} /> New build <kbd>＋</kbd>
        </button>
        <div className="sidebar-label">
          YOUR WORKSPACE <span>{boot?.sessions.length ?? 0}</span>
        </div>
        <div className="sessions">
          {boot?.sessions.map((s) => (
            <button
              key={s.id}
              className={`session-item ${selected === s.id ? "active" : ""}`}
              onClick={() => select(s.id)}
            >
              <MessageSquare size={14} />
              <span>{s.title}</span>
              {selected === s.id && <span className="tiny-dot" />}
            </button>
          ))}
        </div>
        <button
          className={`sidebar-link ${panel === "catalog" ? "active" : ""}`}
          onClick={() => setPanel(panel === "catalog" ? null : "catalog")}
        >
          <Component size={16} /> Component library <span>30</span>
        </button>
        <button className="sidebar-link" onClick={() => setPanel("usage")}>
          <Zap size={16} /> Usage & costs <ArrowUpRight size={14} />
        </button>
        <div className="sidebar-bottom">
          <div className="sandbox-note">
            <ShieldCheck size={17} />
            <div>
              <strong>Local sandbox</strong>
              <p>Real components. Test payments.</p>
            </div>
          </div>
          <div className="profile">
            <div className="avatar">G</div>
            <div>
              Personal workspace<small>Build something worth shipping.</small>
            </div>
          </div>
        </div>
      </aside>
      <section className="main-workspace">
        <header className="workspace-header">
          <div className="breadcrumbs">
            Workspace <span>/</span>
            <strong>{session?.title ?? "New build"}</strong>
            <ChevronDown size={13} />
          </div>
          <div className="header-actions">
            <span className="status-chip">
              <span /> Saved locally
            </span>
            <button
              className="publish-btn"
              onClick={showRelease}
              disabled={!session || working}
            >
              <Globe size={14} /> Ship project <ArrowUpRight size={13} />
            </button>
          </div>
        </header>
        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button aria-label="Dismiss error" onClick={() => setError("")}>
              <X size={14} />
            </button>
          </div>
        )}
        <div className="work-area">
          <main className="canvas-area">
            <div className="canvas-toolbar">
              <div className="preview-tab">
                <Monitor size={14} /> Preview <span className="tiny-dot" />
              </div>
              <div className="viewport-switch">
                <button
                  aria-label="Desktop preview"
                  className={!mobile ? "chosen" : ""}
                  onClick={() => setMobile(false)}
                >
                  <Monitor size={14} />
                </button>
                <button
                  aria-label="Mobile preview"
                  className={mobile ? "chosen" : ""}
                  onClick={() => setMobile(true)}
                >
                  <Smartphone size={14} />
                </button>
              </div>
              <button
                className="icon-btn"
                aria-label="Refresh preview"
                onClick={() => setFrameKey((k) => k + 1)}
              >
                <RefreshCw size={14} />
              </button>
            </div>
            <div className="canvas-surround">
              <div className={`preview-window ${mobile ? "mobile" : ""}`}>
                <div className="browser-bar">
                  <div className="traffic-lights">
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className="address">
                    <ShieldCheck size={11} />
                    {session?.domain ?? "your-idea.recall.preview"}
                    <span>PRIVATE PREVIEW</span>
                  </div>
                  <ArrowUpRight size={13} />
                </div>
                {session ? (
                  <iframe
                    key={`${selected}-${session.revision}-${frameKey}`}
                    title="Next.js project preview"
                    src={`/preview/${selected}?revision=${session.revision}`}
                    sandbox="allow-scripts allow-same-origin"
                  />
                ) : (
                  <div className="loading-canvas">
                    <Loader2 className="spin" size={24} />
                    <span>Opening your workspace…</span>
                  </div>
                )}
              </div>
            </div>
            <footer className="canvas-footer">
              <span>
                <span className="tiny-dot" /> Next.js preview{" "}
                <span className="muted">·</span> Revision{" "}
                {session?.revision ?? 0}
              </span>
              <span>
                {selectedResources.length} components{" "}
                <span className="muted">·</span>{" "}
                <strong>${(licenceCents / 100).toFixed(2)}</strong> to license{" "}
                <button aria-label="View release quote" onClick={showRelease}>
                  <ArrowUpRight size={13} />
                </button>
              </span>
            </footer>
          </main>
          <aside className="agent-panel">
            <div className="agent-heading">
              <span className="agent-symbol">
                <Sparkles size={16} />
              </span>
              <div>
                <strong>Build with Recall</strong>
                <small>Vercel AI SDK · component placement</small>
              </div>
              <span className="online-dot" />
            </div>
            <div className="agent-transcript">
              {!session?.messages.length && (
                <div className="agent-welcome">
                  <div className="welcome-symbol">
                    <LayoutTemplate size={25} />
                  </div>
                  <h2>
                    Less generation.
                    <br />
                    More great design.
                  </h2>
                  <p>
                    Describe your site. I’ll find the right components and put
                    them together—without rewriting a line of their source.
                  </p>
                  <div className="prompt-examples">
                    {[
                      "A premium fintech landing page, dark with emerald accents",
                      "A minimal portfolio for an independent designer",
                      "A SaaS launch page with animated metrics",
                    ].map((s, i) => (
                      <button key={s} onClick={() => setPrompt(s)}>
                        <span>0{i + 1}</span>
                        {s}
                        <ArrowUpRight size={13} />
                      </button>
                    ))}
                  </div>
                  <div className="agent-capabilities">
                    <Component size={13} /> 21 ready-to-place components{" "}
                    <span>·</span> 3 demo creators
                  </div>
                </div>
              )}
              {session?.messages.map((m) => (
                <div key={m.id} className={`chat-message ${m.role}`}>
                  <div className="message-author">
                    {m.role === "user" ? (
                      <>
                        <span className="mini-avatar">G</span>You
                      </>
                    ) : (
                      <>
                        <Sparkles size={12} />
                        Recall{m.role === "error" ? " · interrupted" : ""}
                      </>
                    )}
                  </div>
                  <p>{m.text}</p>
                </div>
              ))}
              {tools.length > 0 && (
                <div className="tool-activity">
                  {tools.map((t) => (
                    <div key={t.name}>
                      {t.status === "running" ? (
                        <Loader2 className="spin" size={12} />
                      ) : t.status === "error" ? (
                        <X size={12} />
                      ) : (
                        <Check size={12} />
                      )}
                      <span>{t.name.replaceAll("_", " ")}</span>
                      <small>{t.status}</small>
                    </div>
                  ))}
                </div>
              )}
              {stream && (
                <div className="chat-message assistant">
                  <div className="message-author">
                    <Sparkles size={12} /> Recall
                  </div>
                  <p>
                    {stream}
                    <span className="typing-cursor" />
                  </p>
                </div>
              )}
              {session?.running && !stream && (
                <div className="thinking">
                  <Loader2 size={13} className="spin" /> Selecting and placing…
                </div>
              )}
              <div ref={end} />
            </div>
            <div className="composer-wrap">
              <form
                className="composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <textarea
                  aria-label="Describe your site"
                  placeholder="What would you like to build?"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (!session?.running) void send();
                    }
                  }}
                />
                <div className="composer-bottom">
                  <span>
                    <Circle size={7} fill="currentColor" />{" "}
                    <select
                      aria-label="Agent model"
                      value={agentModel}
                      disabled={working || session?.running}
                      onChange={(e) =>
                        setAgentModel(e.target.value as AgentModel)
                      }
                    >
                      <option value="azure" disabled={!config?.azure}>
                        {config?.model ?? "Azure OpenAI"} · Azure
                      </option>
                      <option
                        value="gemini-flash-lite"
                        disabled={!config?.gemini}
                      >
                        Gemini 2.5 Flash-Lite
                      </option>
                    </select>
                  </span>
                  {session?.running ? (
                    <button
                      type="button"
                      aria-label="Stop agent"
                      className="send"
                      onClick={() =>
                        void action(async () => {
                          await api(`/${selected}/abort`, {});
                        })
                      }
                    >
                      <Square size={13} />
                    </button>
                  ) : (
                    <button
                      className="send"
                      aria-label="Send prompt"
                      disabled={
                        !prompt.trim() ||
                        working ||
                        !session ||
                        !(agentModel === "gemini-flash-lite"
                          ? config?.gemini
                          : config?.azure)
                      }
                    >
                      <ArrowUp size={17} />
                    </button>
                  )}
                </div>
              </form>
              <div className="composer-note">
                <ShieldCheck size={11} /> Your agent places. Your creators get
                credit.
              </div>
            </div>
            <button className="cost-bar" onClick={() => setPanel("usage")}>
              <span>
                <Zap size={12} /> Session inference
              </span>
              <strong>
                {usd(total)}
                {unknown ? " + unpriced" : ""}
              </strong>
              <span>
                {config?.fx
                  ? `₹${(total * config.fx).toFixed(4)}`
                  : "INR not configured"}
              </span>
            </button>
          </aside>
        </div>
      </section>
      {panel && (
        <div className="drawer-backdrop" onClick={() => setPanel(null)}>
          <section
            className="detail-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={
              panel === "catalog"
                ? "Component library"
                : panel === "usage"
                  ? "Usage and costs"
                  : "Ship project"
            }
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <div className="eyebrow">RECALL WORKSPACE</div>
                <h2>
                  {panel === "catalog"
                    ? "The component library"
                    : panel === "usage"
                      ? "Know what you spend."
                      : "Ready when you are."}
                </h2>
              </div>
              <button
                className="icon-btn"
                aria-label="Close panel"
                onClick={() => setPanel(null)}
              >
                <X size={18} />
              </button>
            </header>
            {panel === "catalog" && (
              <>
                <p className="drawer-description">
                  Pinned upstream sources, preserved MIT licences. Prices and
                  creator identities are demo fixtures—not exclusive rights to
                  this code.
                </p>
                {session && session.plan.placements.length > 0 && (
                  <div className="info-box mb-6">
                    <h3>
                      Retained placements · {session.plan.placements.length}
                    </h3>
                    {session.plan.placements.map((p) => (
                      <div className="quote-row" key={p.key}>
                        <span className="small">
                          {p.text || p.componentId}
                          <small className="muted block">
                            {p.componentId} · {p.region}
                          </small>
                        </span>
                        <button
                          className="icon-btn"
                          aria-label={`Remove ${p.key}`}
                          disabled={working || session.running}
                          onClick={() =>
                            void action(async () => {
                              await api(`/${selected}/plan`, {
                                ...session.plan,
                                placements: session.plan.placements.filter(
                                  (x) => x.key !== p.key,
                                ),
                              });
                              await refresh(selected!);
                            })
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <label className="catalog-search">
                  <Search size={15} />
                  <input
                    placeholder="Search 30 components…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <div className="catalog-list">
                  {boot?.catalog
                    .filter((c) =>
                      (c.name + " " + c.id)
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    )
                    .map((c) => (
                      <div className="catalog-card" key={c.id}>
                        <div className="catalog-card-top">
                          <span className="component-icon">
                            <Component size={18} />
                          </span>
                          <span className="licence-tag">MIT</span>
                          <strong>
                            ${(c.demo_price_cents / 100).toFixed(2)}
                          </strong>
                        </div>
                        <h3>{c.name}</h3>
                        <p>
                          {c.provider_name} <span>· demo provider</span>
                        </p>
                        <small>{c.id}</small>
                        <div className="catalog-card-bottom">
                          <a
                            href={c.source_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Upstream <ArrowUpRight size={11} />
                          </a>
                          <button
                            disabled={
                              !c.supported || working || session?.running
                            }
                            onClick={() => void add(c)}
                          >
                            {c.supported ? (
                              <>
                                <Plus size={12} /> Place
                              </>
                            ) : (
                              "Not integrated"
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </>
            )}
            {panel === "usage" && (
              <>
                <p className="drawer-description">
                  Azure or Gemini powers the Vercel AI SDK agent. Jev handles
                  narrow decisions. Costs are estimates from versioned
                  per-request rates, not provider invoices.
                </p>
                <div className="usage-total">
                  <span>THIS SESSION · INFERENCE</span>
                  <strong>{usd(total)}</strong>
                  <p>
                    {config?.fx
                      ? `₹${(total * config.fx).toFixed(6)} · FX snapshot ${config.fxDate ?? "date not set"}`
                      : "Set USD_INR_RATE and USD_INR_RATE_DATE for INR conversion."}
                  </p>
                  {unknown && (
                    <p className="warning-text">
                      Some requests have unconfigured prices or unknown usage.
                      The displayed amount is only the known subtotal.
                    </p>
                  )}
                </div>
                {["azure", "gemini", "jev"].map((provider) => {
                  const u = costs.find((c) => c.provider === provider);
                  return (
                    <div className="usage-provider" key={provider}>
                      <div>
                        <span className="component-icon">
                          {provider === "azure" ? (
                            <Terminal size={17} />
                          ) : (
                            <Zap size={17} />
                          )}
                        </span>
                        <div>
                          <h3>
                            {provider === "azure"
                              ? "Azure OpenAI · AI SDK"
                              : provider === "gemini"
                                ? "Gemini 2.5 Flash-Lite · AI SDK"
                                : "TypeSafe Jev · Cloudflare"}
                          </h3>
                          <p>
                            {u?.calls ?? 0} requests ·{" "}
                            {(u?.input ?? 0).toLocaleString()} in /{" "}
                            {(u?.output ?? 0).toLocaleString()} out
                          </p>
                        </div>
                        <strong>{usd((u?.nanoUsd ?? 0) / 1e9)}</strong>
                      </div>
                      {!!u?.unknown && (
                        <p className="warning-text">
                          {u.unknown} request(s) unpriced or usage unknown.
                        </p>
                      )}
                    </div>
                  );
                })}
                <div className="info-box">
                  <h3>Across all saved builds</h3>
                  <p>
                    {usd(
                      (boot?.lifetimeUsage ?? []).reduce(
                        (n, u) => n + u.nanoUsd / 1e9,
                        0,
                      ),
                    )}{" "}
                    known inference subtotal
                    {boot?.lifetimeUsage.some((u) => u.unknown > 0)
                      ? " + unpriced requests"
                      : ""}
                    . Azure, Gemini and Jev remain separate in the usage ledger.
                  </p>
                  <h3 className="mt-4">Separate from creator licences</h3>
                  <p>
                    Your final component quote is $
                    {(licenceCents / 100).toFixed(2)}. Browsing and discarded
                    components are not charged. No token-savings benchmark has
                    been claimed.
                  </p>
                </div>
                {!config?.azureRates && (
                  <div className="info-box warning">
                    <h3>Azure prices need configuration</h3>
                    <p>
                      Set AZURE_INPUT_USD_PER_MILLION,
                      AZURE_OUTPUT_USD_PER_MILLION and
                      AZURE_CACHED_USD_PER_MILLION to your deployment’s rates.
                      Token counts still persist.
                    </p>
                  </div>
                )}
              </>
            )}
            {panel === "release" && (
              <>
                <p className="drawer-description">
                  Experiment freely. License only what you keep. Source export
                  is real; domain verification and deployment are explicitly
                  simulated.
                </p>
                <div className="release-section">
                  <h3>
                    <Component size={15} /> Final retained resources{" "}
                    <span>{quote?.resources.length ?? 0}</span>
                  </h3>
                  {quote?.resources.map((r) => (
                    <div className="quote-row" key={r.id}>
                      <div>
                        <strong>{r.id}</strong>
                        <small>{r.provider} · fictional provider</small>
                      </div>
                      <span>
                        {quote.due.some((d) => d.id === r.id)
                          ? `$${(r.cents / 100).toFixed(2)}`
                          : "Licensed"}
                      </span>
                    </div>
                  ))}
                  <div className="quote-total">
                    <span>Due now · USD</span>
                    <strong>${((quote?.amount ?? 0) / 100).toFixed(2)}</strong>
                  </div>
                  <button
                    className="primary-btn wide"
                    disabled={
                      working ||
                      !quote?.due.length ||
                      !config?.stripe ||
                      !config?.webhook
                    }
                    onClick={() =>
                      void action(async () => {
                        const result = await api<{ url?: string }>(
                          `/${selected}/checkout`,
                          {},
                        );
                        if (result.url) location.assign(result.url);
                      })
                    }
                  >
                    <ShieldCheck size={15} /> Pay with Stripe · test mode{" "}
                    <ArrowUpRight size={14} />
                  </button>
                  {!config?.webhook && (
                    <p className="warning-text">
                      Set STRIPE_WEBHOOK_SECRET via stripe listen before
                      accepting payment. The gate will not trust a browser
                      redirect.
                    </p>
                  )}
                  <button
                    className="secondary-btn wide"
                    disabled={working}
                    onClick={() =>
                      void action(async () => {
                        await api(`/${selected}/cancel-checkout`, {});
                        await refresh(selected!);
                        setQuote(await api<Quote>(`/${selected}/quote`));
                      })
                    }
                  >
                    Cancel outstanding unpaid checkout
                  </button>
                  <button
                    className="secondary-btn wide"
                    disabled={
                      working || !quote?.resources.length || !!quote?.due.length
                    }
                    onClick={() =>
                      void action(async () => {
                        const response = await fetch(
                          `/api/workspace/${selected}/export`,
                        );
                        if (!response.ok)
                          throw new Error((await response.json()).error);
                        const url = URL.createObjectURL(await response.blob());
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = "recall-project.zip";
                        link.click();
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      })
                    }
                  >
                    <Download size={15} /> Download licensed Next.js source
                  </button>
                </div>
                <div className="release-section">
                  <h3>
                    <Globe size={15} /> Registered domain{" "}
                    <span className="mock-label">MOCK</span>
                  </h3>
                  <div className="domain-field">
                    <input
                      aria-label="Registered domain"
                      placeholder="studio.example.com"
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                    />
                    <button
                      disabled={working || !domain}
                      onClick={() =>
                        void action(async () => {
                          await api(`/${selected}/domain`, { domain });
                          await refresh(selected!);
                          setQuote(await api<Quote>(`/${selected}/quote`));
                        })
                      }
                    >
                      Register
                    </button>
                  </div>
                  <p className="muted small">
                    No DNS lookup or ownership verification is performed.
                  </p>
                  <button
                    className="secondary-btn wide"
                    disabled={
                      working ||
                      !session?.domain ||
                      !!quote?.due.length ||
                      !quote?.resources.length
                    }
                    onClick={() =>
                      void action(async () => {
                        await api(`/${selected}/deploy`, { domain });
                        await refresh(selected!);
                      })
                    }
                  >
                    <Globe size={14} /> Simulate deployment
                  </button>
                  {session?.deployment && (
                    <div className="success-note">
                      <Check size={14} /> Simulated live · {session.domain}
                    </div>
                  )}
                </div>
                <div className="info-box">
                  <h3>Creator accounting, honestly labelled</h3>
                  <p>
                    100% of the gross demo component price becomes a recorded
                    creator liability. No Connect transfers or bank payouts are
                    claimed. Your current Indian test account requires
                    eligibility verification for multi-seller settlement.
                  </p>
                  {session?.allocations.map((a) => (
                    <p key={a.provider}>
                      {a.provider}: ${(a.cents / 100).toFixed(2)} · {a.status}
                    </p>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
