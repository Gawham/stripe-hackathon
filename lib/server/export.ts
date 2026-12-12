import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { assertLicensed, certificate } from "./billing";
import { resource, source } from "./catalog";
import { sessionRow } from "./db";
import { rendererSource } from "@/lib/component-definitions";
import { planSchema } from "@/lib/contracts";
export function exportProject(id: string) {
  const q = assertLicensed(id),
    plan = planSchema.parse(JSON.parse(sessionRow(id).plan));
  const files: Record<string, Uint8Array> = {};
  const add = (file: string, text: string) => {
    files[file] = strToU8(text);
  };
  for (const r of q.resources) {
    const original = source(r.id)
      .toString("utf8")
      .replace('from "cn"', 'from "@/lib/utils"');
    add(`components/catalog/${r.id}.tsx`, original);
    const row = resource(r.id);
    files[`licenses/${r.id.split("/")[0]}.txt`] = readFileSync(
      path.join(process.cwd(), "catalog", row.license_path),
    );
  }
  add(
    "components/preview/catalog-renderers.tsx",
    rendererSource(q.resources.map((r) => r.id)),
  );
  files["components/preview/site.tsx"] = readFileSync(
    path.join(process.cwd(), "components/preview/site.tsx"),
  );
  files["lib/utils.ts"] = readFileSync(
    path.join(process.cwd(), "lib/utils.ts"),
  );
  add(
    "lib/contracts.ts",
    `export type Placement = {key:string;componentId:string;region:'hero'|'features'|'stats'|'cta'|'footer';text:string;description:string;value:number};\nexport type Plan={title:string;subtitle:string;theme:'dark'|'light';accent:string;placements:Placement[]};`,
  );
  add(
    "app/page.tsx",
    `import {SitePreview} from '@/components/preview/site';\nimport plan from './plan.json';\nimport type {Plan} from '@/lib/contracts';\nexport default function Page(){return <SitePreview plan={plan as Plan}/>;}`,
  );
  add("app/plan.json", JSON.stringify(plan, null, 2));
  add(
    "app/layout.tsx",
    `import './globals.css';import type {ReactNode} from 'react';export default function Layout({children}:{children:ReactNode}){return <html lang="en"><body>{children}</body></html>}`,
  );
  files["app/globals.css"] = readFileSync(
    path.join(process.cwd(), "app/globals.css"),
  );
  add(
    "package.json",
    JSON.stringify(
      {
        name: "recall-export",
        private: true,
        scripts: { dev: "next dev", build: "next build", start: "next start" },
        dependencies: {
          next: "16.5.1",
          react: "19.3.1",
          "react-dom": "19.3.1",
          tailwindcss: "4.3.3",
          "@tailwindcss/turbopack": "4.3.3",
          motion: "15.0.2",
          "radix-ui": "1.8.4",
          clsx: "^2.1.1",
          "tailwind-merge": "^3.0.0",
          "class-variance-authority": "^0.7.1",
        },
        devDependencies: {
          typescript: "^5",
          "@types/react": "^19",
          "@types/react-dom": "^19",
          "@types/node": "^24",
        },
      },
      null,
      2,
    ),
  );
  add(
    "next.config.ts",
    `export default {turbopack:{rules:{'*.css':{loaders:['@tailwindcss/turbopack'],as:'*.css'}}}};`,
  );
  add(
    "tsconfig.json",
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2017",
          lib: ["dom", "esnext"],
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          module: "esnext",
          moduleResolution: "bundler",
          esModuleInterop: true,
          jsx: "react-jsx",
          resolveJsonModule: true,
          plugins: [{ name: "next" }],
          paths: { "@/*": ["./*"] },
        },
        include: ["**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
        exclude: ["node_modules"],
      },
      null,
      2,
    ),
  );
  add("recall-licence.json", JSON.stringify(certificate(id), null, 2));
  add(
    "README.md",
    "# Recall export\n\nRun `npm install` then `npm run dev`. Only retained catalogue sources are included. Original MIT permissions and notices remain in licenses/. Provider names and royalty prices are fictional demo fixtures. The signed receipt is entitlement evidence, not copy prevention.\n",
  );
  return zipSync(files);
}
