// Trusted adapter templates. Models supply only validated text/number props, never these expressions.
export const definitions: Record<
  string,
  { symbols: string; expression: string }
> = {
  "shadcn-ui/button": {
    symbols: "Button",
    expression: '<Button size="lg">{p.text || "Get started"}</Button>',
  },
  "shadcn-ui/card": {
    symbols: "Card, CardHeader, CardTitle, CardDescription",
    expression:
      "<Card><CardHeader><CardTitle>{p.text}</CardTitle><CardDescription>{p.description}</CardDescription></CardHeader></Card>",
  },
  "shadcn-ui/badge": {
    symbols: "Badge",
    expression: '<Badge variant="secondary">{p.text}</Badge>',
  },
  "shadcn-ui/input": {
    symbols: "Input",
    expression:
      '<Input aria-label={p.text || "Email"} placeholder={p.text || "Your email address"}/>',
  },
  "shadcn-ui/label": {
    symbols: "Label",
    expression: "<Label>{p.text}</Label>",
  },
  "shadcn-ui/separator": { symbols: "Separator", expression: "<Separator />" },
  "shadcn-ui/skeleton": {
    symbols: "Skeleton",
    expression: '<Skeleton className="h-20 w-full rounded-xl" />',
  },
  "shadcn-ui/textarea": {
    symbols: "Textarea",
    expression:
      '<Textarea aria-label={p.text || "Message"} placeholder={p.text || "Your message"}/>',
  },
  "shadcn-ui/switch": {
    symbols: "Switch",
    expression:
      '<div className="flex items-center gap-3"><Switch aria-label={p.text || "Toggle"}/><span>{p.text}</span></div>',
  },
  "shadcn-ui/progress": {
    symbols: "Progress",
    expression:
      '<div className="space-y-3"><p>{p.text}</p><Progress aria-label={p.text || "Progress"} value={Math.min(p.value,100)}/></div>',
  },
  "magicui/blur-fade": {
    symbols: "BlurFade",
    expression:
      '<BlurFade><h3 className="text-2xl font-semibold">{p.text}</h3><p className="mt-3 opacity-60">{p.description}</p></BlurFade>',
  },
  "magicui/border-beam": {
    symbols: "BorderBeam",
    expression:
      '<div className="relative rounded-2xl border p-8"><BorderBeam/><h3 className="text-xl">{p.text}</h3><p className="mt-3 opacity-60">{p.description}</p></div>',
  },
  "magicui/animated-gradient-text": {
    symbols: "AnimatedGradientText",
    expression:
      '<AnimatedGradientText className="text-3xl font-semibold">{p.text}</AnimatedGradientText>',
  },
  "magicui/animated-shiny-text": {
    symbols: "AnimatedShinyText",
    expression:
      '<AnimatedShinyText className="text-lg">{p.text}</AnimatedShinyText>',
  },
  "magicui/aurora-text": {
    symbols: "AuroraText",
    expression:
      '<AuroraText className="text-4xl font-semibold tracking-tight">{p.text}</AuroraText>',
  },
  "magicui/dot-pattern": {
    symbols: "DotPattern",
    expression:
      '<div className="relative min-h-32 overflow-hidden rounded-2xl border p-8"><DotPattern className="opacity-25"/><div className="relative"><h3 className="text-xl">{p.text}</h3><p className="mt-3 opacity-60">{p.description}</p></div></div>',
  },
  "magicui/grid-pattern": {
    symbols: "GridPattern",
    expression:
      '<div className="relative min-h-32 overflow-hidden rounded-2xl border p-8"><GridPattern className="opacity-20"/><div className="relative"><h3 className="text-xl">{p.text}</h3><p className="mt-3 opacity-60">{p.description}</p></div></div>',
  },
  "magicui/marquee": {
    symbols: "Marquee",
    expression:
      '<Marquee pauseOnHover><span className="px-8 text-xl font-semibold opacity-60">{p.text}</span><span className="px-8 text-xl opacity-40">{p.description}</span></Marquee>',
  },
  "magicui/number-ticker": {
    symbols: "NumberTicker",
    expression:
      '<div><NumberTicker value={p.value} className="text-5xl font-semibold"/><p className="mt-3 opacity-60">{p.text}</p></div>',
  },
  "motion-primitives/border-trail": {
    symbols: "BorderTrail",
    expression:
      '<div className="relative rounded-2xl border p-8"><BorderTrail/><h3 className="text-xl">{p.text}</h3><p className="mt-3 opacity-60">{p.description}</p></div>',
  },
  "motion-primitives/spotlight": {
    symbols: "Spotlight",
    expression:
      '<div className="relative overflow-hidden rounded-2xl border p-8"><Spotlight className="opacity-30"/><h3 className="relative text-xl">{p.text}</h3><p className="relative mt-3 opacity-60">{p.description}</p></div>',
  },
};
export function rendererSource(ids: string[]) {
  return (
    `'use client';\nimport type { Placement } from '@/lib/contracts';\n` +
    ids
      .map(
        (id) =>
          `import { ${definitions[id].symbols} } from '@/components/catalog/${id}';`,
      )
      .join("\n") +
    "\nexport function CatalogComponent({p}:{p:Placement}) { switch(p.componentId) {\n" +
    ids
      .map(
        (id) =>
          `case ${JSON.stringify(id)}: return (${definitions[id].expression});`,
      )
      .join("\n") +
    "\ndefault: return null;\n}}\n"
  );
}
