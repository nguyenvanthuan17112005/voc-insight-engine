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
  ["copilot", "Trợ lý phân tích AI"],
];

const MODES = [
  { name: "desktop-light", viewport: { width: 1440, height: 900 }, dark: false },
  { name: "desktop-dark", viewport: { width: 1440, height: 900 }, dark: true },
  { name: "desktop-1080-dark", viewport: { width: 1920, height: 1080 }, dark: true, screens: ["copilot"], captureEmpty: true },
  { name: "desktop-768-dark", viewport: { width: 1366, height: 768 }, dark: true, screens: ["copilot"], captureEmpty: true },
  { name: "tablet-light", viewport: { width: 820, height: 1180 }, dark: false, screens: ["overview", "copilot"] },
  { name: "phone-light", viewport: { width: 390, height: 844 }, dark: false, mobile: true, captureEmpty: true },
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

async function openScreen(page, label) {
  const menu = page.getByRole("button", { name: "Mở menu điều hướng" });
  if (await menu.isVisible().catch(() => false)) await menu.click();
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
  await context.addInitScript(({ dark, mobile }) => {
    localStorage.setItem("voc-theme", dark ? "dark" : "light");
    if (mobile) {
      localStorage.setItem("voc_sidebar_collapsed", "true");
    }
  }, { dark: mode.dark, mobile: Boolean(mode.mobile) });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push(String(e)));

  await page.goto(`${BASE}/#login`);
  await page.getByText("Kiểm duyệt viên", { exact: true }).first().click();
  await page.waitForLoadState("networkidle").catch(() => {});

  const modeScreens = mode.screens ? SCREENS.filter(([id]) => mode.screens.includes(id)) : SCREENS;
  for (const [id, label] of modeScreens) {
    consoleErrors.length = 0;
    let error = null;
    try {
      await openScreen(page, label, mode.mobile);
      if (id === "copilot") {
        const emptyMetrics = await page.evaluate(() => {
          const docScroll = document.documentElement.scrollHeight;
          const innerH = window.innerHeight;
          const log = document.querySelector('[role="log"]');
          const logScroll = log ? log.scrollHeight : -1;
          const logClient = log ? log.clientHeight : -1;
          const signOutBtn = Array.from(document.querySelectorAll("button")).find((b) =>
            (b.textContent || "").includes("Đăng xuất"),
          );
          const signOutRect = signOutBtn ? signOutBtn.getBoundingClientRect() : null;
          return {
            docScroll,
            innerH,
            logScroll,
            logClient,
            signOutTop: signOutRect ? signOutRect.top : null,
            signOutBottom: signOutRect ? signOutRect.bottom : null,
          };
        });
        if (emptyMetrics.docScroll > emptyMetrics.innerH + 1) {
          error = `Trang cuộn tổng thể khi trống: scrollHeight=${emptyMetrics.docScroll} > innerHeight=${emptyMetrics.innerH}`;
        } else if (emptyMetrics.logScroll > emptyMetrics.logClient) {
          error = `Vùng tin nhắn có thanh cuộn khi trống: scrollHeight=${emptyMetrics.logScroll} > clientHeight=${emptyMetrics.logClient}`;
        } else if (
          !mode.mobile &&
          (emptyMetrics.signOutTop === null ||
            emptyMetrics.signOutTop < 0 ||
            emptyMetrics.signOutBottom > emptyMetrics.innerH)
        ) {
          error = `Nút Đăng xuất bị cắt khỏi khung nhìn: ${JSON.stringify(emptyMetrics)}`;
        }
        if (mode.captureEmpty) {
          const emptyShot = `${mode.name}-copilot-empty.png`;
          await page.screenshot({ path: join(OUT, emptyShot), fullPage: true });
          const emptyOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          const emptyAxe = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze();
          results.push({
            mode: mode.name,
            screen: "copilot-empty",
            label: "Trợ lý AI (trống)",
            screenshot: emptyShot,
            error,
            overflowPx: emptyOverflow,
            consoleErrors: [...consoleErrors],
            violations: emptyAxe.violations.map((x) => ({
              id: x.id,
              impact: x.impact,
              help: x.help,
              count: x.nodes.length,
              examples: x.nodes.slice(0, 3).map((n) => ({
                target: n.target.join(" "),
                summary: (n.failureSummary || "").split("\n").slice(0, 2).join(" "),
              })),
            })),
          });
          const ev = results.at(-1);
          console.log(
            `${mode.name.padEnd(17)} ${"empty".padEnd(9)} axe=${ev.violations.reduce((s, x) => s + x.count, 0)} ` +
              `overflow=${emptyOverflow}px console=${ev.consoleErrors.length}${error ? " ERROR" : ""}`,
          );
        }

        const input = page.locator("#copilot-query-input");
        const sendBtn = page.getByRole("button", { name: "Gửi câu hỏi" });
        await input.fill("Có phản ánh nào cần xử lý gấp không?");
        await sendBtn.click();
        await page.waitForFunction(
          () => document.querySelectorAll('button[aria-label="Chép câu trả lời"]').length >= 1,
          null,
          { timeout: 60000 }
        );
        await input.fill("cụ thể những cái nào");
        await sendBtn.click();
        await page.waitForFunction(
          () => document.querySelectorAll('button[aria-label="Chép câu trả lời"]').length >= 2,
          null,
          { timeout: 60000 }
        );
        if (mode.dark) {
          await input.click();
          await input.fill("Kiểm tra chữ chế độ tối");
        }
        await page.waitForTimeout(400);
        const afterScroll = await page.evaluate(() => ({
          docScroll: document.documentElement.scrollHeight,
          innerH: window.innerHeight,
        }));
        if (!error && afterScroll.docScroll > afterScroll.innerH + 1) {
          error = `Trang cuộn tổng thể sau khi chat: scrollHeight=${afterScroll.docScroll} > innerHeight=${afterScroll.innerH}`;
        }
      }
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
    if (id === "copilot" && (mode.name === "desktop-light" || mode.name === "phone-light")) {
      consoleErrors.length = 0;
      let alertsErr = null;
      try {
        await page.locator('button[aria-controls="copilot-alerts-panel"]').click();
        await page.locator("#copilot-alerts-panel").waitFor({ state: "visible", timeout: 5000 });
        await page.waitForTimeout(250);
        const bounds = await page.evaluate(() => {
          const el = document.getElementById("copilot-alerts-panel");
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, innerWidth: window.innerWidth };
        });
        if (!bounds || bounds.left < 0 || bounds.right > bounds.innerWidth) {
          alertsErr = `Bảng Cảnh báo tràn khung nhìn: ${JSON.stringify(bounds)}`;
        }
      } catch (e) {
        alertsErr = `Không mở được bảng Cảnh báo: ${String(e).split("\n")[0]}`;
      }
      const alertsShot = `${mode.name}-copilot-alerts.png`;
      await page.screenshot({ path: join(OUT, alertsShot), fullPage: true });
      const alertsOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      const alertsAxe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      const stillVisible = await page.locator("#copilot-alerts-panel").isVisible().catch(() => false);
      if (!alertsErr && stillVisible) {
        alertsErr = "Nhấn Esc không đóng được bảng Cảnh báo";
      }
      results.push({
        mode: mode.name,
        screen: "copilot-alerts",
        label: "Cảnh báo Trợ lý AI",
        screenshot: alertsShot,
        error: alertsErr,
        overflowPx: alertsOverflow,
        consoleErrors: [...consoleErrors],
        violations: alertsAxe.violations.map((x) => ({
          id: x.id,
          impact: x.impact,
          help: x.help,
          count: x.nodes.length,
          examples: x.nodes.slice(0, 3).map((n) => ({
            target: n.target.join(" "),
            summary: (n.failureSummary || "").split("\n").slice(0, 2).join(" "),
          })),
        })),
      });
      const av = results.at(-1);
      console.log(
        `${mode.name.padEnd(13)} ${"alerts".padEnd(9)} axe=${av.violations.reduce((s, x) => s + x.count, 0)} ` +
          `overflow=${alertsOverflow}px console=${av.consoleErrors.length}${alertsErr ? " ERROR" : ""}`,
      );
    }
  }
  if (mode.mobile) {
    consoleErrors.length = 0;
    let menuErr = null;
    try {
      await page.getByRole("button", { name: "Mở menu điều hướng" }).click();
      await page.waitForTimeout(300);
      const navLabelVisible = await page.getByRole("navigation").getByText("Tổng quan", { exact: true }).isVisible();
      if (!navLabelVisible) {
        menuErr = "Menu điện thoại không hiện chữ 'Tổng quan'";
      }
    } catch (e) {
      menuErr = `Không mở được menu điện thoại: ${String(e).split("\n")[0]}`;
    }
    const shot = `${mode.name}-menu.png`;
    await page.screenshot({ path: join(OUT, shot), fullPage: true });
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    results.push({
      mode: mode.name,
      screen: "menu",
      label: "Menu điều hướng",
      screenshot: shot,
      error: menuErr,
      overflowPx: 0,
      consoleErrors: [...consoleErrors],
      violations: axe.violations.map((x) => ({
        id: x.id,
        impact: x.impact,
        help: x.help,
        count: x.nodes.length,
        examples: x.nodes.slice(0, 3).map((n) => ({
          target: n.target.join(" "),
          summary: (n.failureSummary || "").split("\n").slice(0, 2).join(" "),
        })),
      })),
    });
    const mv = results.at(-1);
    console.log(
      `${mode.name.padEnd(13)} ${"menu".padEnd(9)} axe=${mv.violations.reduce((s, x) => s + x.count, 0)} ` +
        `overflow=0px console=${mv.consoleErrors.length}${menuErr ? " ERROR" : ""}`,
    );
    await page.keyboard.press("Escape").catch(() => {});
  }
  await context.close();
}
await browser.close();
writeFileSync(join(OUT, "results.json"), JSON.stringify(results, null, 2));
console.log(`\nĐã lưu ${results.length} ảnh và results.json vào ${OUT}`);
