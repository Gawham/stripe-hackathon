import { handleWebhook } from "@/lib/server/billing";
export async function POST(request: Request) {
  try {
    const signature = request.headers.get("stripe-signature");
    if (!signature)
      return Response.json({ error: "Signature required" }, { status: 400 });
    const text = await request.text();
    if (text.length > 1000000) return new Response(null, { status: 413 });
    await handleWebhook(text, signature);
    return Response.json({ received: true });
  } catch {
    return Response.json(
      {
        error:
          "Webhook signature, payment validation or processing failed. Retry after fixing configuration.",
      },
      { status: 400 },
    );
  }
}
