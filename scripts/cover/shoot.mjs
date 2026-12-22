// Renders scripts/cover/index.html into cover.png. Needs Chrome or Chromium.
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const SANDBOX_CHROMIUM = "/opt/pw-browsers/chromium"; // preinstalled where Valeryia works
const BROWSER = existsSync(SANDBOX_CHROMIUM) ? { executablePath: SANDBOX_CHROMIUM } : { channel: "chrome" };

const server = await createServer({ configFile: false, server: { port: 0 } });
await server.listen();
const browser = await chromium.launch({ ...BROWSER, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 630, height: 500 }, deviceScaleFactor: 2 });
  page.on("pageerror", (err) => console.error(err.message));
  await page.goto(`http://localhost:${server.httpServer.address().port}/scripts/cover/index.html`);
  await page.waitForSelector("html[data-ready=true]", { state: "attached", timeout: 120_000 });
  await page.screenshot({ path: "cover.png" });
  console.log("Saved cover.png");
} finally {
  await browser.close();
  await server.close();
}
