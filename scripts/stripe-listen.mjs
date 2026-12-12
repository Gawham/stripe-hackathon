import { execFileSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync, chmodSync } from "node:fs";

// Invoke with node --env-file=.env. Keys are passed via the child environment, never arguments.
if (!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_"))
  throw new Error("A Stripe test key is required.");
const env = { ...process.env, STRIPE_API_KEY: process.env.STRIPE_SECRET_KEY };
let secret;
try {
  const output = execFileSync("stripe", ["listen", "--print-secret"], {
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30000,
  });
  secret = output.match(/whsec_[A-Za-z0-9]+/)?.[0];
} catch {
  throw new Error(
    "Could not retrieve a CLI webhook secret. Check Stripe CLI access.",
  );
}
if (!secret) throw new Error("CLI did not return a webhook signing secret.");
let text = readFileSync(".env", "utf8");
if (/^STRIPE_WEBHOOK_SECRET=/m.test(text))
  text = text.replace(
    /^STRIPE_WEBHOOK_SECRET=.*$/m,
    `STRIPE_WEBHOOK_SECRET=${secret}`,
  );
else
  text += `\n# Local Stripe CLI webhook signing secret\nSTRIPE_WEBHOOK_SECRET=${secret}\n`;
writeFileSync(".env", text, { mode: 0o600 });
chmodSync(".env", 0o600);
console.log(
  "Webhook secret stored privately in .env. Forwarding test events to localhost:3000/api/stripe/webhook. Restart a production server to reload it.",
);
const child = spawn(
  "stripe",
  [
    "listen",
    "--events",
    "checkout.session.completed,checkout.session.async_payment_succeeded,charge.refunded,charge.dispute.created",
    "--forward-to",
    "http://127.0.0.1:3000/api/stripe/webhook",
  ],
  { env, stdio: ["inherit", "pipe", "pipe"] },
);
for (const pipe of [child.stdout, child.stderr])
  pipe.on("data", (chunk) =>
    process.stdout.write(
      chunk
        .toString()
        .replace(/whsec_[A-Za-z0-9]+/g, "[webhook secret hidden]"),
    ),
  );
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
