"use client";
import type { Plan } from "@/lib/contracts";
import { CatalogComponent } from "./catalog-renderers";

export function SitePreview({ plan }: { plan: Plan }) {
  return (
    <div
      className={`site ${plan.theme === "dark" ? "dark" : ""}`}
      data-accent={plan.accent}
    >
      <nav className="site-nav">
        <span className="site-brand">
          {plan.title.split(" ").slice(0, 2).join(" ")}
          <span className="brand-dot" />
        </span>
        <span>Built with independent design</span>
      </nav>
      <main className="site-content">
        <header className="site-hero">
          <div className="site-eyebrow">DESIGNED TO BE DIFFERENT</div>
          <h1>{plan.title}</h1>
          <p>{plan.subtitle}</p>
          <div className="hero-components">
            {plan.placements
              .filter((p) => p.region === "hero")
              .map((p) => (
                <div key={p.key} data-component={p.componentId}>
                  <CatalogComponent p={p} />
                </div>
              ))}
          </div>
        </header>
        {(["features", "stats", "cta", "footer"] as const).map((region) => {
          const items = plan.placements.filter((p) => p.region === region);
          if (!items.length) return null;
          return (
            <section key={region} className={`site-region site-${region}`}>
              {items.map((p) => (
                <div key={p.key} data-component={p.componentId}>
                  <CatalogComponent p={p} />
                </div>
              ))}
            </section>
          );
        })}
        {!plan.placements.length && (
          <div className="site-empty">
            <div className="empty-orbit">✳</div>
            <h2>A blank canvas. Not a blank start.</h2>
            <p>21 integrated components. Human-made. Ready to place.</p>
          </div>
        )}
      </main>
      <footer className="site-footer">
        <span>{plan.title}</span>
        <span>Thoughtfully assembled. Never regenerated.</span>
      </footer>
    </div>
  );
}
