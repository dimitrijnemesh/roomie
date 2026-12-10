// Smoke test: start the production build and check that the main pages open.
// Run after `npm run build`:  npm run smoke
// Works on Windows, macOS and Linux (no shell commands).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";

const PORT = Number(process.env.SMOKE_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const PAGES = ["/", "/login", "/register", "/forgot-password"];

if (!existsSync(".next/BUILD_ID")) {
  console.error("Немає збірки. Спершу запусти: npm run build");
  process.exit(1);
}

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(timeoutMs = 30_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      await fetch(BASE);
      return;
    } catch {
      await sleep(300);
    }
  }
  throw new Error(`Сервер не запустився на ${BASE} за ${timeoutMs / 1000} с`);
}

let failed = 0;
try {
  await waitForServer();
  for (const page of PAGES) {
    const res = await fetch(BASE + page);
    const html = await res.text();
    const ok = res.status === 200 && html.includes("Roomie");
    if (!ok) failed++;
    console.log(`${ok ? "✓" : "✗"} ${page} — ${res.status}`);
  }
} catch (e) {
  failed++;
  console.error(e instanceof Error ? e.message : e);
} finally {
  server.kill();
}

console.log(failed ? `Димовий тест не пройшов (${failed})` : `Димовий тест пройшов: ${PAGES.length} сторінки відкриваються`);
process.exit(failed ? 1 : 0);
