import { copyFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
mkdirSync(".runtime", { recursive: true });
const database = path.resolve(".runtime/e2e.sqlite3");
for (const suffix of ["", "-wal", "-shm", ".before-app.bak"])
  rmSync(database + suffix, { force: true });
copyFileSync(
  existsSync("catalog/catalog.sqlite3.before-app.bak")
    ? "catalog/catalog.sqlite3.before-app.bak"
    : "catalog/catalog.sqlite3",
  database,
);
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3100",
  ],
  { env: { ...process.env, DATABASE_PATH: database }, stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
