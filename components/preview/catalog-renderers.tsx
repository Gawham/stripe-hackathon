"use client";
import type { Placement } from "@/lib/contracts";
import { Button } from "@/components/catalog/shadcn-ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/catalog/shadcn-ui/card";
import { Badge } from "@/components/catalog/shadcn-ui/badge";
import { Input } from "@/components/catalog/shadcn-ui/input";
import { Label } from "@/components/catalog/shadcn-ui/label";
import { Separator } from "@/components/catalog/shadcn-ui/separator";
import { Skeleton } from "@/components/catalog/shadcn-ui/skeleton";
import { Textarea } from "@/components/catalog/shadcn-ui/textarea";
import { Switch } from "@/components/catalog/shadcn-ui/switch";
import { Progress } from "@/components/catalog/shadcn-ui/progress";
import { BlurFade } from "@/components/catalog/magicui/blur-fade";
import { BorderBeam } from "@/components/catalog/magicui/border-beam";
import { AnimatedGradientText } from "@/components/catalog/magicui/animated-gradient-text";
import { AnimatedShinyText } from "@/components/catalog/magicui/animated-shiny-text";
import { AuroraText } from "@/components/catalog/magicui/aurora-text";
import { DotPattern } from "@/components/catalog/magicui/dot-pattern";
import { GridPattern } from "@/components/catalog/magicui/grid-pattern";
import { Marquee } from "@/components/catalog/magicui/marquee";
import { NumberTicker } from "@/components/catalog/magicui/number-ticker";
import { BorderTrail } from "@/components/catalog/motion-primitives/border-trail";
import { Spotlight } from "@/components/catalog/motion-primitives/spotlight";
export function CatalogComponent({ p }: { p: Placement }) {
  switch (p.componentId) {
    case "shadcn-ui/button":
      return <Button size="lg">{p.text || "Get started"}</Button>;
    case "shadcn-ui/card":
      return (
        <Card>
          <CardHeader>
            <CardTitle>{p.text}</CardTitle>
            <CardDescription>{p.description}</CardDescription>
          </CardHeader>
        </Card>
      );
    case "shadcn-ui/badge":
      return <Badge variant="secondary">{p.text}</Badge>;
    case "shadcn-ui/input":
      return (
        <Input
          aria-label={p.text || "Email"}
          placeholder={p.text || "Your email address"}
        />
      );
    case "shadcn-ui/label":
      return <Label>{p.text}</Label>;
    case "shadcn-ui/separator":
      return <Separator />;
    case "shadcn-ui/skeleton":
      return <Skeleton className="h-20 w-full rounded-xl" />;
    case "shadcn-ui/textarea":
      return (
        <Textarea
          aria-label={p.text || "Message"}
          placeholder={p.text || "Your message"}
        />
      );
    case "shadcn-ui/switch":
      return (
        <div className="flex items-center gap-3">
          <Switch aria-label={p.text || "Toggle"} />
          <span>{p.text}</span>
        </div>
      );
    case "shadcn-ui/progress":
      return (
        <div className="space-y-3">
          <p>{p.text}</p>
          <Progress
            aria-label={p.text || "Progress"}
            value={Math.min(p.value, 100)}
          />
        </div>
      );
    case "magicui/blur-fade":
      return (
        <BlurFade>
          <h3 className="text-2xl font-semibold">{p.text}</h3>
          <p className="mt-3 opacity-60">{p.description}</p>
        </BlurFade>
      );
    case "magicui/border-beam":
      return (
        <div className="relative rounded-2xl border p-8">
          <BorderBeam />
          <h3 className="text-xl">{p.text}</h3>
          <p className="mt-3 opacity-60">{p.description}</p>
        </div>
      );
    case "magicui/animated-gradient-text":
      return (
        <AnimatedGradientText className="text-3xl font-semibold">
          {p.text}
        </AnimatedGradientText>
      );
    case "magicui/animated-shiny-text":
      return (
        <AnimatedShinyText className="text-lg">{p.text}</AnimatedShinyText>
      );
    case "magicui/aurora-text":
      return (
        <AuroraText className="text-4xl font-semibold tracking-tight">
          {p.text}
        </AuroraText>
      );
    case "magicui/dot-pattern":
      return (
        <div className="relative min-h-32 overflow-hidden rounded-2xl border p-8">
          <DotPattern className="opacity-25" />
          <div className="relative">
            <h3 className="text-xl">{p.text}</h3>
            <p className="mt-3 opacity-60">{p.description}</p>
          </div>
        </div>
      );
    case "magicui/grid-pattern":
      return (
        <div className="relative min-h-32 overflow-hidden rounded-2xl border p-8">
          <GridPattern className="opacity-20" />
          <div className="relative">
            <h3 className="text-xl">{p.text}</h3>
            <p className="mt-3 opacity-60">{p.description}</p>
          </div>
        </div>
      );
    case "magicui/marquee":
      return (
        <Marquee pauseOnHover>
          <span className="px-8 text-xl font-semibold opacity-60">
            {p.text}
          </span>
          <span className="px-8 text-xl opacity-40">{p.description}</span>
        </Marquee>
      );
    case "magicui/number-ticker":
      return (
        <div>
          <NumberTicker value={p.value} className="text-5xl font-semibold" />
          <p className="mt-3 opacity-60">{p.text}</p>
        </div>
      );
    case "motion-primitives/border-trail":
      return (
        <div className="relative rounded-2xl border p-8">
          <BorderTrail />
          <h3 className="text-xl">{p.text}</h3>
          <p className="mt-3 opacity-60">{p.description}</p>
        </div>
      );
    case "motion-primitives/spotlight":
      return (
        <div className="relative overflow-hidden rounded-2xl border p-8">
          <Spotlight className="opacity-30" />
          <h3 className="relative text-xl">{p.text}</h3>
          <p className="relative mt-3 opacity-60">{p.description}</p>
        </div>
      );
    default:
      return null;
  }
}
