// UI/UX audit: every workspace screen in light, dark and phone layouts.
//
// For each screen it saves a full-page screenshot and checks:
//   - accessibility with axe-core (WCAG 2.0/2.1 A and AA: contrast, labels, roles, ...)
//   - horizontal overflow (page wider than the screen, common on phones)
//   - browser console errors
//
// Usage (the app must be running, e.g. `python scripts/demo_rfp_required.py --serve`):
//   node scripts/ui-audit.mjs [baseUrl] [outDir]
// Defaults: http://127.0.0.1:8770 and ../docs/evidence/ui-audit
// Uses the Chrome or Edge already installed on the machine; nothing is sent anywhere else.
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const BASE = process.argv[2] || "http://127.0.0.1:8770";
const OUT = resolve(process.argv[3] || "../docs/evidence/ui-audit");
mkdirSync(OUT, { recursive: true });

const SCREENS = [
  ["overview", "Tổng quan"],
  ["explorer", "Phản hồi khách hàng"],
  ["themes", "Chủ đề và cảm xúc"],
  ["review", "Kiểm duyệt AI"],
  ["priority", "Phản ánh cần ưu tiên"],
  ["intake", "Nhập liệu và xử lý lỗi"],
  ["reports", "Báo cáo và xuất dữ liệu"],
];

const MODES = [
  { name: "desktop-light", viewport: { width: 1440, height: 900 }, dark: false },
  { name: "desktop-dark", viewport: { width: 1440, height: 900 }, dark: true },
  { name: "phone-light", viewport: { width: 390, height: 844 }, dark: false, mobile: true },
];

async function launch() {
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({ channel });
    } catch {
      /* try the next installed browser */
    }
  }
  throw new Error("No Chrome, Edge or Playwright Chromium found.");
}

async function openScreen(page, label, mobile) {
  if (mobile) {
    const menu = page.getByRole("button", { name: "Mở menu điều hướng" });
    if (await menu.isVisible().catch(() => false)) await menu.click();
  }
  // Nav buttons may carry a count badge ("Kiểm duyệt AI 5"), so match the start of the name.
  const name = new RegExp("^" + label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  await page.getByRole("button", { name }).first().click();
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1200); // let entrance animations finish before measuring
}

const browser = await launch();
const results = [];
for (const mode of MODES) {
  const context = await browser.newContext({
    viewport: mode.viewport,
    isMobile: Boolean(mode.mobile),
    hasTouch: Boolean(mode.mobile),
    reducedMotion: "reduce",
  });
  await context.addInitScript((dark) => localStorage.setItem("voc-theme", dark ? "dark" : "light"), mode.dark);
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push(String(e)));

  await page.goto(`${BASE}/#login`);
  await page.getByText("Kiểm duyệt viên", { exact: true }).first().click();
  await page.waitForLoadState("networkidle").catch(() => {});

  for (const [id, label] of SCREENS) {
    consoleErrors.length = 0;
    let error = null;
    try {
      await openScreen(page, label, mode.mobile);
    } catch (e) {
      error = `Không mở được màn hình: ${String(e).split("\n")[0]}`;
    }
    const shot = `${mode.name}-${id}.png`;
    await page.screenshot({ path: join(OUT, shot), fullPage: true });
    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    results.push({
      mode: mode.name,
      screen: id,
      label,
      screenshot: shot,
      error,
      overflowPx,
      consoleErrors: [...consoleErrors],
      violations: axe.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        count: v.nodes.length,
        examples: v.nodes.slice(0, 3).map((n) => ({
          target: n.target.join(" "),
          summary: (n.failureSummary || "").split("\n").slice(0, 2).join(" "),
        })),
      })),
    });
    const v = results.at(-1);
    console.log(
      `${mode.name.padEnd(13)} ${id.padEnd(9)} axe=${v.violations.reduce((s, x) => s + x.count, 0)} ` +
        `overflow=${overflowPx}px console=${v.consoleErrors.length}${error ? " ERROR" : ""}`,
    );
  }
  await context.close();
}
await browser.close();
writeFileSync(join(OUT, "results.json"), JSON.stringify(results, null, 2));
console.log(`\nĐã lưu ${results.length} ảnh và results.json vào ${OUT}`);
