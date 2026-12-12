import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { requestOrigin } from "@/lib/server/http";
import { SitePreview } from "@/components/preview/site";
import { sessionRow } from "@/lib/server/db";
import { planSchema } from "@/lib/contracts";
async function Preview({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  requestOrigin(new Request("http://localhost", { headers: await headers() }));
  const { id } = await params;
  const s = sessionRow(id);
  return <SitePreview plan={planSchema.parse(JSON.parse(s.plan))} />;
}
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div>Loading preview…</div>}>
      <Preview params={params} />
    </Suspense>
  );
}
