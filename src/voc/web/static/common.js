// Nâng cấp bởi: Minh_Trung
let ALL_THEMES = [
  "response_time",
  "quotation_clarity",
  "delivery_communication",
  "product_documentation",
  "service_coordination",
  "reported_product_concern",
  "spam",
];

const THEME_LABELS = {
  response_time: "Thời gian phản hồi",
  quotation_clarity: "Rõ ràng báo giá",
  delivery_communication: "Thông tin giao hàng",
  product_documentation: "Tài liệu sản phẩm",
  service_coordination: "Phối hợp dịch vụ",
  reported_product_concern: "Vấn đề sản phẩm",
  spam: "Tin rác (Spam)",
};

const SENTIMENT_LABELS = {
  negative: "Tiêu cực",
  positive: "Tích cực",
  mixed: "Hỗn hợp",
  neutral: "Trung lập",
};

window.__vocUser = null;
window.__vocOnAuthChange = null;
window.__vocActivePageKey = null;

function _hasI18n() {
  return typeof window.tText === "function" && window.__vocActivePageKey !== "compliance";
}

function _t(key, fallbackVi, params) {
  if (_hasI18n()) return window.tText(key, params);
  if (!params) return fallbackVi;
  return String(fallbackVi).replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
}

function _th(key, fallbackVi, params, inline = false) {
  if (_hasI18n()) return window.tHtml(key, params, inline);
  if (!params) return fallbackVi;
  return String(fallbackVi).replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
}

function getThemeLabel(key) {
  if (_hasI18n() && window.VOC_I18N && window.VOC_I18N.themes && window.VOC_I18N.themes[key]) {
    return window.tText(`themes.${key}`);
  }
  return THEME_LABELS[key] || key || "";
}

function getSentimentLabel(key) {
  if (_hasI18n() && window.VOC_I18N && window.VOC_I18N.sentiments && window.VOC_I18N.sentiments[key]) {
    return window.tText(`sentiments.${key}`);
  }
  return SENTIMENT_LABELS[key] || key || "";
}

function getActiveRole() {
  return (window.__vocUser && window.__vocUser.role) || "analyst";
}

function getActiveUser() {
  return window.__vocUser;
}

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(message, isError = false) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("error", isError);
  el.classList.remove("hidden");
  el.onclick = () => {
    clearTimeout(showToast._timer);
    el.classList.add("hidden");
  };
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add("hidden"), 4500);
}

async function api(url, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  const res = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (res.status === 401) {
    window.__vocUser = null;
    updateAuthBadge();
    if (!options.suppressAuthModal) {
      openLoginModal(data.error || _t("auth.login_required", "Yêu cầu đăng nhập hợp lệ (SEC 01/02)."));
    }
    throw new Error(data.error || _t("auth.login_required_or_revoked", "Yêu cầu đăng nhập hợp lệ hoặc phiên đã bị thu hồi."));
  }
  if (!res.ok) {
    throw new Error(data.error || _t("common.request_failed", "Yêu cầu thất bại."));
  }
  return data;
}

function highlightText(text, evidence) {
  if (!text || !text.trim()) return "";
  if (!evidence || evidence.length === 0) return escapeHtml(text);

  const sorted = [...evidence].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.type === "priority" && b.type !== "priority") return -1;
    if (b.type === "priority" && a.type !== "priority") return 1;
    return b.end - a.end;
  });

  const merged = [];
  let cursor = 0;
  for (const span of sorted) {
    if (span.start < cursor || span.end <= span.start) continue;
    merged.push(span);
    cursor = span.end;
  }

  let html = "";
  let pos = 0;
  for (const span of merged) {
    html += escapeHtml(text.slice(pos, span.start));
    const cls = span.type === "priority" ? "hl-priority" : "hl-theme";
    html += `<mark class="${cls}" title="${escapeHtml(span.label)}">${escapeHtml(text.slice(span.start, span.end))}</mark>`;
    pos = span.end;
  }
  html += escapeHtml(text.slice(pos));
  return html;
}

function debounce(fn, waitMs = 250) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}

function renderLoginModalText() {
  const titleEl = document.getElementById("auth-modal-title");
  if (titleEl) titleEl.innerHTML = _th("auth.modal_title", "ĐĂNG NHẬP HỆ THỐNG (SEC 01 / SEC 02)", null, true);
  const closeBtn = document.getElementById("auth-modal-close");
  if (closeBtn) closeBtn.textContent = _t("common.close", "Đóng");
  const uLbl = document.getElementById("auth-username-label");
  if (uLbl) uLbl.innerHTML = _th("auth.username_label", "Tên đăng nhập", null, true);
  const pLbl = document.getElementById("auth-password-label");
  if (pLbl) pLbl.innerHTML = _th("auth.password_label", "Mật khẩu", null, true);
  const pInput = document.getElementById("auth-password");
  if (pInput) pInput.placeholder = _t("auth.password_placeholder", "Nhập mật khẩu...");
  const submitBtn = document.getElementById("auth-submit-btn");
  if (submitBtn) submitBtn.textContent = _t("auth.login_btn", "Đăng nhập");
  const demoHint = document.getElementById("auth-demo-hint");
  if (demoHint) {
    demoHint.innerHTML = _th(
      "auth.demo_hint",
      "Đăng nhập nhanh tài khoản Demo (tắt được bằng biến môi trường <code>VOC_DEMO_ACCOUNTS_ENABLED=false</code>):"
    );
  }
}

function ensureLoginModal() {
  if (document.getElementById("voc-auth-modal")) {
    renderLoginModalText();
    return;
  }
  const wrap = document.createElement("div");
  wrap.id = "voc-auth-modal";
  wrap.className = "auth-modal-backdrop hidden";
  wrap.innerHTML = `
    <div class="auth-modal-card">
      <div class="auth-modal-head">
        <strong id="auth-modal-title"></strong>
        <button type="button" id="auth-modal-close" class="btn btn-secondary btn-sm"></button>
      </div>
      <p id="auth-modal-msg" class="subtitle" style="margin-bottom:10px;"></p>
      <form id="voc-login-form" class="auth-form">
        <label id="auth-username-label"></label>
        <input id="auth-username" type="text" placeholder="admin / reviewer / analyst" required />
        <label id="auth-password-label"></label>
        <input id="auth-password" type="password" required />
        <button type="submit" id="auth-submit-btn" class="btn btn-ok" style="margin-top:8px;"></button>
      </form>
      <div id="auth-demo-box" class="auth-demo-box hidden">
        <div id="auth-demo-hint" class="subtitle" style="font-size:11px; margin-bottom:6px;"></div>
        <div id="auth-demo-buttons" class="auth-demo-buttons"></div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);
  renderLoginModalText();
  const msgEl = document.getElementById("auth-modal-msg");
  if (msgEl) msgEl.textContent = _t("auth.modal_default_msg", "Mọi API nội bộ yêu cầu phiên đăng nhập hợp lệ được xác thực phía server.");

  document.getElementById("auth-modal-close").addEventListener("click", () => {
    wrap.classList.add("hidden");
  });

  document.getElementById("voc-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("auth-username").value.trim();
    const password = document.getElementById("auth-password").value;
    await performLogin(username, password);
  });
}

async function performLogin(username, password) {
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || _t("auth.login_failed", "Đăng nhập thất bại."));
    }
    window.__vocUser = data;
    updateAuthBadge();
    closeLoginModal();
    await syncTaxonomyThemes();
    showToast(_t("auth.login_success", "Đăng nhập thành công: {username} ({role})", { username: data.username, role: data.role }));
    if (typeof window.__vocOnAuthChange === "function") {
      window.__vocOnAuthChange(data.role);
    }
  } catch (err) {
    const msg = document.getElementById("auth-modal-msg");
    if (msg) msg.textContent = err.message;
    showToast(err.message, true);
  }
}

async function openLoginModal(message = "") {
  ensureLoginModal();
  const modal = document.getElementById("voc-auth-modal");
  const msg = document.getElementById("auth-modal-msg");
  if (msg && message) msg.textContent = message;
  modal.classList.remove("hidden");

  try {
    const res = await fetch("/api/auth/demo-accounts", { credentials: "same-origin" });
    const data = await res.json();
    const box = document.getElementById("auth-demo-box");
    const btnWrap = document.getElementById("auth-demo-buttons");
    if (data.enabled && Array.isArray(data.accounts) && data.accounts.length) {
      box.classList.remove("hidden");
      btnWrap.innerHTML = data.accounts
        .map(
          (a) =>
            `<button type="button" class="btn btn-secondary btn-sm" data-demo-user="${escapeHtml(a.username)}" data-demo-pass="${escapeHtml(a.demo_password || "")}">${escapeHtml(a.username)} (${escapeHtml(a.role)})</button>`
        )
        .join("");
      btnWrap.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", async () => {
          document.getElementById("auth-username").value = btn.dataset.demoUser;
          document.getElementById("auth-password").value = btn.dataset.demoPass;
          await performLogin(btn.dataset.demoUser, btn.dataset.demoPass);
        });
      });
    } else {
      box.classList.add("hidden");
    }
  } catch {
    // ignore demo metadata fetch failure
  }
}

function closeLoginModal() {
  const modal = document.getElementById("voc-auth-modal");
  if (modal) modal.classList.add("hidden");
}

function updateAuthBadge() {
  const box = document.getElementById("auth-status-box");
  if (!box) return;
  const user = window.__vocUser;
  if (user) {
    box.innerHTML = `
      <span class="mono" style="font-size:11px;">${escapeHtml(user.username)} [${escapeHtml(user.role)}]</span>
      <button type="button" id="btn-switch-account" class="btn btn-secondary btn-sm">${escapeHtml(_t("auth.switch_account", "Đổi TK"))}</button>
      <button type="button" id="btn-logout" class="btn btn-danger btn-sm">${escapeHtml(_t("auth.logout", "Thoát"))}</button>
    `;
    document.getElementById("btn-switch-account").addEventListener("click", () => {
      openLoginModal(_t("auth.switch_prompt", "Đăng nhập bằng tài khoản khác để kiểm thử phân quyền SEC 01."));
    });
    document.getElementById("btn-logout").addEventListener("click", async () => {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      window.__vocUser = null;
      updateAuthBadge();
      showToast(_t("auth.logout_toast", "Đã đăng xuất và thu hồi phiên hiện tại (SEC 02)."));
      openLoginModal(_t("auth.logout_prompt", "Phiên đã được thu hồi. Vui lòng đăng nhập lại."));
    });
  } else {
    box.innerHTML = `
      <span class="mono" style="font-size:11px; color:var(--yellow);">${escapeHtml(_t("auth.not_logged_in", "CHƯA ĐĂNG NHẬP"))}</span>
      <button type="button" id="btn-open-login" class="btn btn-ok btn-sm">${escapeHtml(_t("auth.login_btn", "Đăng nhập"))}</button>
    `;
    document.getElementById("btn-open-login").addEventListener("click", () => openLoginModal());
  }
}

async function syncTaxonomyThemes() {
  try {
    const lex = await api("/api/lexicon", { suppressAuthModal: true });
    if (Array.isArray(lex.taxonomy) && lex.taxonomy.length) {
      ALL_THEMES = lex.taxonomy.map((t) => t.theme_name);
    }
  } catch {
    // keep default 6 themes
  }
}

async function initAuthSession() {
  try {
    const me = await api("/api/auth/me", { suppressAuthModal: true });
    window.__vocUser = me;
    updateAuthBadge();
    await syncTaxonomyThemes();
    return me;
  } catch {
    window.__vocUser = null;
    updateAuthBadge();
    openLoginModal(_t("auth.initial_prompt", "Vui lòng đăng nhập (hoặc chọn 1 trong 3 tài khoản Demo bên dưới)."));
    return null;
  }
}

function mountTopbar(activeKey, onRoleChange) {
  window.__vocActivePageKey = activeKey;
  window.__vocOnAuthChange = onRoleChange;
  const navItems = [
    { key: "simulation", href: "/employee/simulation", label: "00_SIM_ENV" },
    { key: "intake", href: "/employee/intake", label: "01_INTAKE" },
    { key: "classification", href: "/employee/classification", label: "02_CLASSIFY" },
    { key: "measurement", href: "/employee/measurement", label: "03_MEASURE" },
    { key: "reports", href: "/employee/reports", label: "04_REPORTS" },
    { key: "review", href: "/employee/review", label: "05_REVIEW" },
    { key: "lexicon", href: "/employee/lexicon", label: "06_LEXICON" },
    { key: "compliance", href: "/employee/compliance", label: "07_RFP_MAP" },
  ];

  const header = document.getElementById("app-topbar");
  if (!header) return;

  document.body.classList.add("has-admin-sidebar");
  header.classList.add("admin-sidebar");

  const linksHtml = navItems
    .map((n) => {
      const cls = [
        "nav-link",
        n.key === activeKey ? "active" : "",
        n.extra || "",
      ].filter(Boolean).join(" ");
      return `<a class="${cls}" href="${n.href}">${n.label}</a>`;
    })
    .join("");

  const showSwitcher = activeKey !== "compliance" && typeof window.renderLangSwitcherHtml === "function";
  const switcherHtml = showSwitcher ? window.renderLangSwitcherHtml() : "";

  header.innerHTML = `
    <a class="brand brand-link" href="/">
      <div class="brand-title">VOC_ENGINE // ADMIN</div>
      <div class="brand-sub">DETERMINISTIC + SEC_01/SEC_04</div>
    </a>
    <nav class="nav-links">${linksHtml}</nav>
  `;

  let topUtility = document.getElementById("admin-utility-header");
  if (!topUtility) {
    topUtility = document.createElement("div");
    topUtility.id = "admin-utility-header";
    topUtility.className = "admin-utility-header";
    document.body.insertBefore(topUtility, header.nextSibling);
  }
  const activeNav = navItems.find((n) => n.key === activeKey);
  topUtility.innerHTML = `
    <div class="admin-utility-left mono">${escapeHtml(activeNav ? activeNav.label : "WORKSPACE")}</div>
    <div class="admin-utility-right">
      ${switcherHtml}
      <div id="auth-status-box" class="role-box"></div>
    </div>
  `;

  if (showSwitcher && typeof window.bindLangSwitchers === "function") {
    window.bindLangSwitchers(topUtility);
    window.onLangChange(() => {
      updateAuthBadge();
      renderLoginModalText();
      if (typeof window.__vocOnAuthChange === "function") {
        window.__vocOnAuthChange(getActiveRole());
      }
    });
  }

  ensureLoginModal();
  initAuthSession();
}

function mountCustomerTopbar(onLangRefresh) {
  window.__vocActivePageKey = "customer";
  const header = document.getElementById("app-topbar");
  if (!header) return;

  const showSwitcher = typeof window.renderLangSwitcherHtml === "function";
  const switcherHtml = showSwitcher ? window.renderLangSwitcherHtml() : "";

  header.innerHTML = `
    <div class="brand">
      <div class="brand-title">SONGNHAT VIETNAM // CUSTOMER CARE</div>
      <div class="brand-sub" data-i18n="common.brand_sub_customer" data-i18n-inline>CỔNG TIẾP NHẬN Ý KIẾN &amp; HỖ TRỢ KHÁCH HÀNG</div>
    </div>
    <div class="topbar-right">
      ${switcherHtml}
    </div>
  `;

  if (showSwitcher) {
    window.applyI18n(header);
    window.bindLangSwitchers(header);
    if (typeof onLangRefresh === "function") {
      window.onLangChange(onLangRefresh);
    }
  }
}

function renderSec04Grid(containerId, disclosure) {
  const el = document.getElementById(containerId);
  if (!el || !disclosure) return;

  const c1Pass = disclosure.overall_threshold_met;
  const c2Applied = disclosure.complementary_suppression_applied;
  const c3Safe = disclosure.ranking_safe;
  const c4Safe = disclosure.period_differencing_safe;
  const c5Allowed = disclosure.quote_preview_allowed;

  el.innerHTML = `
    <div class="sec04-card ${c1Pass ? "sec-pass" : "sec-block"}">
      <span class="sec04-code">SEC_04.1 // K-ANONYMITY</span>
      <span class="sec04-title">${_th("sec04.c1_title", "Ngưỡng >= {k} khách", { k: disclosure.min_customers_k })}</span>
      <span class="sec04-detail">${c1Pass
        ? _th("sec04.c1_detail_pass", "Hiện có {n} khách định danh (ĐẠT)", { n: disclosure.overall_known_customers })
        : _th("sec04.c1_detail_block", "Hiện có {n} khách định danh (CHẶN CHIA SẺ)", { n: disclosure.overall_known_customers })}</span>
    </div>
    <div class="sec04-card ${c2Applied ? "sec-block" : "sec-pass"}">
      <span class="sec04-code">SEC_04.2 // COMPLEMENTARY</span>
      <span class="sec04-title">${_th("sec04.c2_title", "Ẩn ô bù trừ")}</span>
      <span class="sec04-detail">${c2Applied
        ? _th("sec04.c2_applied", "Đang ẩn thêm ô nhỏ kế tiếp (server-side)")
        : _th("sec04.c2_ok", "Không có ô lẻ đơn độc")}</span>
    </div>
    <div class="sec04-card ${c3Safe ? "sec-pass" : "sec-block"}">
      <span class="sec04-code">SEC_04.3 // RANKING_GUARD</span>
      <span class="sec04-title">${_th("sec04.c3_title", "Chặn xếp hạng & diễn giải")}</span>
      <span class="sec04-detail">${_th("sec04.c3_detail", "{n} phân khúc bị ẩn phía server", { n: disclosure.suppressed_segments.length })}</span>
    </div>
    <div class="sec04-card ${c4Safe ? "sec-pass" : "sec-block"}">
      <span class="sec04-code">SEC_04.4 // PERIOD_DIFF</span>
      <span class="sec04-title">${_th("sec04.c4_title", "Chống suy luận chênh kỳ")}</span>
      <span class="sec04-detail">${c4Safe
        ? _th("sec04.c4_safe", "So sánh đa kỳ an toàn")
        : _th("sec04.c4_block", "Chưa đủ >= 5 khách cho mỗi kỳ/chênh lệch")}</span>
    </div>
    <div class="sec04-card ${c5Allowed ? "sec-pass" : "sec-alert"}">
      <span class="sec04-code">SEC_04.5 // QUOTE_ACCESS</span>
      <span class="sec04-title">${_th("sec04.c5_title", "Quyền xem trích dẫn gốc")}</span>
      <span class="sec04-detail">${c5Allowed
        ? _th("sec04.c5_allowed", "Được phép xem trích dẫn (Reviewer/Admin)")
        : _th("sec04.c5_blocked", "Đã ẩn trích dẫn & mã khách phía server")}</span>
    </div>
  `;
}
