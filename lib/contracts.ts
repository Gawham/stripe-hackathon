import { z } from "zod";

export const supportedIds = [
  "shadcn-ui/button",
  "shadcn-ui/card",
  "shadcn-ui/badge",
  "shadcn-ui/input",
  "shadcn-ui/label",
  "shadcn-ui/separator",
  "shadcn-ui/skeleton",
  "shadcn-ui/textarea",
  "shadcn-ui/switch",
  "shadcn-ui/progress",
  "magicui/blur-fade",
  "magicui/border-beam",
  "magicui/animated-gradient-text",
  "magicui/animated-shiny-text",
  "magicui/aurora-text",
  "magicui/dot-pattern",
  "magicui/grid-pattern",
  "magicui/marquee",
  "magicui/number-ticker",
  "motion-primitives/border-trail",
  "motion-primitives/spotlight",
] as const;
export const placementSchema = z
  .object({
    key: z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/),
    componentId: z.enum(supportedIds),
    region: z.enum(["hero", "features", "stats", "cta", "footer"]),
    text: z.string().max(180).default(""),
    description: z.string().max(500).default(""),
    value: z.number().min(0).max(1000000).default(75),
  })
  .strict();
export const planSchema = z
  .object({
    title: z.string().min(1).max(120),
    subtitle: z.string().max(500),
    theme: z.enum(["dark", "light"]),
    accent: z.enum(["violet", "emerald", "blue", "orange"]),
    placements: z.array(placementSchema).max(40),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (new Set(p.placements.map((x) => x.key)).size !== p.placements.length)
      ctx.addIssue({
        code: "custom",
        message: "Placement keys must be unique",
      });
  });
export type Plan = z.infer<typeof planSchema>;
export type Placement = Plan["placements"][number];
export const emptyPlan: Plan = {
  title: "Your next great idea",
  subtitle:
    "Describe what you want to build. Your agent will find and place real components from the catalogue.",
  theme: "dark",
  accent: "violet",
  placements: [],
};
export type CatalogItem = {
  id: string;
  name: string;
  description: string;
  category: string;
  provider_name: string;
  provider_id: string;
  demo_price_cents: number;
  currency: string;
  sha256: string;
  commit_sha: string;
  source_url: string;
  license_spdx: string;
  upstream_author: string;
  supported: boolean;
};
export type Usage = {
  provider: string;
  calls: number;
  input: number;
  output: number;
  nanoUsd: number;
  unknown: number;
};
export type WorkspaceSession = {
  model: AgentModel;
  eventCursor: number;
  id: string;
  title: string;
  updated: string;
  plan: Plan;
  revision: number;
  running: boolean;
  messages: { id: number; role: string; text: string }[];
  usage: Usage[];
  domain: string | null;
  deployment: string | null;
  licensed: string[];
  allocations: { provider: string; cents: number; status: string }[];
};
export type SessionSummary = { id: string; title: string; updated: string };
export const agentModelSchema = z.enum(["azure", "gemini-flash-lite"]);
export type AgentModel = z.infer<typeof agentModelSchema>;
export type Configuration = {
  azure: boolean;
  gemini: boolean;
  jev: boolean;
  stripe: boolean;
  webhook: boolean;
  model: string;
  fx: number | null;
  fxDate: string | null;
  azureRates: boolean;
  localOnly: true;
};
