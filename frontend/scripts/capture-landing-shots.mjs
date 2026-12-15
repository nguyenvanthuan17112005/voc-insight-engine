import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(frontendDir, "..");
const outDir = path.join(frontendDir, "src", "assets", "landing-shots");

const PORT = 8770;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function blurSensitiveNumbersAndIds(page) {
  await page.evaluate(() => {
    const existing = document.getElementById("landing-shot-blur-style");
    if (!existing) {
      const style = document.createElement("style");
      style.id = "landing-shot-blur-style";
      style.textContent = `
        [data-blur-shot="1"] {
          filter: blur(6px) !important;
          user-select: none !important;
        }
      `;
      document.head.appendChild(style);
    }

    // Blur numeric KPI values, counts, and DEMO- IDs in text nodes
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const targets = [];
    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue?.trim() || "";
      if (!text) continue;
      if (/DEMO-[A-Z0-9-]+/i.test(text) || /^\d+([.,]\d+)?%?$/.test(text) || /\b\d+\s*(phản hồi|vụ việc|khách hàng)\b/i.test(text)) {
        const el = node.parentElement;
        if (el && !el.closest("nav") && !el.closest("aside")) {
          targets.push(el);
        }
      }
    }
    for (const el of targets) {
      el.setAttribute("data-blur-shot", "1");
    }
  });
}

async function launchBrowser() {
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      // try next
    }
  }
  throw new Error("Could not launch Chromium/Chrome/Edge");
}

async function isServerUp(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });

  let serverProc = null;
  if (!(await isServerUp(BASE_URL))) {
    serverProc = spawn("python", ["scripts/demo_rfp_required.py", "--serve", "--port", String(PORT)], {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForServer(BASE_URL);
  }

  let browser;
  try {
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    // Log in via quick-login as reviewer
    await page.goto(`${BASE_URL}/#login`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Kiểm duyệt viên/i }).click();
    await page.waitForSelector("aside", { timeout: 15000 });
    await page.waitForTimeout(800);

    const views = [
      { key: "overview", navText: "Tổng quan" },
      { key: "review", navText: "Kiểm duyệt AI" },
      { key: "copilot", navText: "Trợ lý phân tích AI" },
    ];

    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => {
        localStorage.setItem("voc-theme", t);
        document.documentElement.classList.toggle("dark", t === "dark");
      }, theme);
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("aside", { timeout: 15000 });
      await page.waitForTimeout(600);

      for (const view of views) {
        const navBtn = page.locator("aside button").filter({ hasText: view.navText }).first();
        await navBtn.click();
        await page.waitForTimeout(900);
        await blurSensitiveNumbersAndIds(page);
        await page.waitForTimeout(200);

        const filePath = path.join(outDir, `${view.key}-${theme}.png`);
        await page.screenshot({ path: filePath, fullPage: false });
        console.log(`Captured ${filePath}`);
      }
    }
  } finally {
    if (browser) await browser.close();
    if (serverProc) serverProc.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
