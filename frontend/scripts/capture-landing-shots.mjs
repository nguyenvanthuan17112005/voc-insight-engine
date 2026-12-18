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

async function waitForToastsToClear(page) {
  await page.waitForTimeout(3500);
  await page
    .waitForFunction(() => {
      const live = document.querySelector('[role="status"][aria-live="polite"]');
      return !live || live.children.length === 0;
    }, { timeout: 5000 })
    .catch(() => {});
}

async function getMainCropRect(page, cropY, maxHeight = 760) {
  const layout = await page.evaluate(() => {
    const aside = document.querySelector("aside");
    const asideRect = aside ? aside.getBoundingClientRect() : null;
    const cropX = asideRect ? Math.round(asideRect.right) + 8 : 260;
    return {
      cropX,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
  const width = Math.max(400, Math.round(layout.viewportWidth - layout.cropX - 8));
  const y = Math.max(0, Math.round(cropY));
  const height = Math.max(300, Math.min(maxHeight, layout.viewportHeight - y - 8));
  return { x: layout.cropX, y, width, height };
}

async function getOverviewCropY(page) {
  return page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if ((node.nodeValue || "").includes("Số phản hồi hợp lệ")) {
        let el = node.parentElement;
        while (el && el !== document.body) {
          const cs = getComputedStyle(el);
          if (cs.display.includes("grid")) {
            return Math.max(135, Math.round(el.getBoundingClientRect().top - 12));
          }
          el = el.parentElement;
        }
      }
    }
    return 156;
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
      viewport: { width: 1440, height: 940 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    // Log in via quick-login as reviewer
    await page.goto(`${BASE_URL}/#login`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Kiểm duyệt viên/i }).click();
    await page.waitForSelector("aside", { timeout: 15000 });
    await waitForToastsToClear(page);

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
      await waitForToastsToClear(page);

      for (const view of views) {
        const navBtn = page.locator("aside button").filter({ hasText: view.navText }).first();
        await navBtn.click();
        await page.waitForTimeout(900);

        let cropY = 72;
        if (view.key === "overview") {
          cropY = await getOverviewCropY(page);
        } else if (view.key === "copilot") {
          const promptBtn = page.getByRole("button", { name: /Khách phàn nàn gì nhiều nhất/i });
          await promptBtn.click();
          await page.waitForSelector('button[aria-label="Chép câu trả lời"]', { timeout: 30000 });
          await page.waitForTimeout(600);
          cropY = 64;
        }

        const clip = await getMainCropRect(page, cropY, 760);
        const filePath = path.join(outDir, `${view.key}-${theme}.png`);
        await page.screenshot({ path: filePath, clip });
        console.log(`Captured ${filePath} (clip=${JSON.stringify(clip)})`);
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
