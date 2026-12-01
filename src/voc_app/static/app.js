(() => {
  "use strict";

  const state = {
    view: "overview",
    role: "admin",
    filters: {
      period: "all",
      site: "all",
      channel: "all",
      product_id: "all",
      theme_id: "all",
      sentiment: "all",
      q: "",
      page: 1,
    },
    overview: null,
  };

  const VIEW_TITLES = {
    overview: "Overview",
    explorer: "Feedback Explorer",
    themes: "Themes & Sentiment",
    review: "Staff Review (HITL)",
    priority: "Priority & Allegations",
    intake: "Intake & Quarantine",
    reports: "Reports & Export",
    governance: "Audit & Governance",
  };

  const THEME_LABELS = {
    product_quality: "Chất lượng & Vận hành thiết bị",
    technical_support: "Hỗ trợ kỹ thuật & Bảo hành",
    delivery_leadtime: "Tiến độ giao hàng & Cung ứng",
    customer_service: "Thái độ & Quy trình CSKH",
    pricing_quotation: "Báo giá & Thanh toán",
    safety_incident: "An toàn & Sự cố nghiêm trọng",
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const el = document.getElementById("toastMsg");
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 3200);
  }

  async function apiFetch(url, opts = {}) {
    const headers = {
      ...(opts.headers || {}),
      "X-Voc-Role": state.role,
    };
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  function sentimentBadge(s) {
    const map = {
      positive: "b-pos",
      negative: "b-neg",
      mixed: "b-mix",
      neutral: "b-neu",
    };
    return `<span class="badge ${map[s] || "b-neu"}">${esc(s)}</span>`;
  }

  function formatKw(kw) {
    if (Array.isArray(kw)) return kw.join(", ");
    return String(kw || "");
  }

  function highlightSpan(fullText, span) {
    if (!fullText) return "<em style='color:var(--text-muted)'>(Không có văn bản)</em>";
    if (!span) return esc(fullText);
    const idx = fullText.toLowerCase().indexOf(span.toLowerCase());
    if (idx === -1) return esc(fullText);
    const before = esc(fullText.slice(0, idx));
    const mid = esc(fullText.slice(idx, idx + span.length));
    const after = esc(fullText.slice(idx + span.length));
    return `${before}<mark class="evidence-highlight">${mid}</mark>${after}`;
  }

  function syncFilterDropdowns(opts) {
    if (!opts) return;
    const fill = (id, items, defaultLabel) => {
      const sel = document.getElementById(id);
      const cur = sel.value;
      sel.innerHTML = `<option value="all">${defaultLabel}</option>` +
        items.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
      if (items.includes(cur)) sel.value = cur;
      else sel.value = "all";
    };
    fill("filterSite", opts.sites || [], "All Sites");
    fill("filterChannel", opts.channels || [], "All Channels");
    fill("filterProduct", opts.products || [], "All Products");
  }

  function updateSidebarBadges(overview) {
    const u = overview.units || {};
    document.getElementById("badgeNeedsReview").textContent = u.needs_review_items ?? 0;
    document.getElementById("badgePriority").textContent = u.priority_flagged_items ?? 0;
    const meta = overview.batch_meta || {};
    document.getElementById("updatedMeta").textContent =
      `• Batch ${meta.batch_id || "N/A"} • Synthetic Pilot Data (Labeled)`;
  }

  // --- SVG Chart Renderers (ByteVox Echo visual style) ---
  function renderDonutSvg(sentMap) {
    const entries = [
      { key: "positive", val: sentMap.positive || 0, color: "#45B376" },
      { key: "neutral", val: sentMap.neutral || 0, color: "#94A3B8" },
      { key: "mixed", val: sentMap.mixed || 0, color: "#F59E0B" },
      { key: "negative", val: sentMap.negative || 0, color: "#E14B4B" },
    ];
    const total = entries.reduce((a, b) => a + b.val, 0);
    if (total === 0) return `<div style="text-align:center;padding:48px;color:var(--text-muted)">No aspect data</div>`;

    const r = 64;
    const cx = 110;
    const cy = 96;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const arcs = entries
      .filter((e) => e.val > 0)
      .map((e) => {
        const dash = (e.val / total) * circ;
        const arc = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${e.color}" stroke-width="24"
          stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
        offset += dash;
        return arc;
      })
      .join("");

    return `
      <svg viewBox="0 0 220 192" width="100%" height="192" aria-label="Sentiment Overview Donut">
        ${arcs}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="20" font-weight="700" fill="#0f172a">${total}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="11" fill="#64748b">aspect labels</text>
      </svg>`;
  }

  function renderTrendSvg(series) {
    if (!series || series.length === 0) {
      return `<div style="text-align:center;padding:48px;color:var(--text-muted)">Không có chuỗi ngày hợp lệ (DAT-07)</div>`;
    }
    const w = 360;
    const h = 192;
    const padL = 34;
    const padR = 14;
    const padT = 16;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxVal = Math.max(
      1,
      ...series.map((d) => Math.max(d.positive || 0, d.negative || 0, d.items || 0))
    );

    const xAt = (i) =>
      series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
    const yAt = (v) => padT + plotH - (v / maxVal) * plotH;

    const buildPath = (key) =>
      series
        .map((d, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(d[key] || 0).toFixed(1)}`)
        .join(" ");

    const gridLines = [0, 0.5, 1]
      .map((f) => {
        const y = padT + plotH * (1 - f);
        const val = Math.round(maxVal * f);
        return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#e5e7eb" stroke-dasharray="3 3"/>
                <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">${val}</text>`;
      })
      .join("");

    const step = Math.max(1, Math.ceil(series.length / 5));
    const xLabels = series
      .map((d, i) =>
        i % step === 0 || i === series.length - 1
          ? `<text x="${xAt(i)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="#64748b">${esc(d.date.slice(5))}</text>`
          : ""
      )
      .join("");

    return `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="192" aria-label="Daily Trend Chart">
        ${gridLines}
        <path d="${buildPath("items")}" fill="none" stroke="#3B5BDB" stroke-width="2.2"/>
        <path d="${buildPath("positive")}" fill="none" stroke="#45B376" stroke-width="2"/>
        <path d="${buildPath("negative")}" fill="none" stroke="#E14B4B" stroke-width="2"/>
        ${xLabels}
      </svg>`;
  }

  function renderChannelBarSvg(channelCounts) {
    const entries = Object.entries(channelCounts || {}).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) return `<div style="text-align:center;padding:48px;color:var(--text-muted)">No channel data</div>`;

    const w = 360;
    const h = 192;
    const padL = 36;
    const padR = 12;
    const padT = 16;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxVal = Math.max(1, ...entries.map((e) => e[1]));
    const slotW = plotW / entries.length;
    const barW = Math.min(44, slotW * 0.58);

    const bars = entries
      .map(([name, val], i) => {
        const bh = (val / maxVal) * plotH;
        const x = padL + i * slotW + (slotW - barW) / 2;
        const y = padT + plotH - bh;
        return `
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="6" fill="#7C5CFA"/>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="#475569">${val}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="#64748b">${esc(name)}</text>
        `;
      })
      .join("");

    return `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="192" aria-label="Channel Volume Bar Chart">
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#e5e7eb"/>
        ${bars}
      </svg>`;
  }

  function renderRegionalStackedSvg(regional) {
    const items = (regional || []).slice(0, 5);
    if (items.length === 0) return `<div style="text-align:center;padding:48px;color:var(--text-muted)">No site data</div>`;

    const w = 360;
    const h = 192;
    const padL = 34;
    const padR = 12;
    const padT = 14;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const slotW = plotW / items.length;
    const barW = Math.min(44, slotW * 0.62);

    const bars = items
      .map((st, i) => {
        const total = Math.max(1, st.total);
        const x = padL + i * slotW + (slotW - barW) / 2;
        let curY = padT + plotH;
        const segs = [
          { val: st.positive, color: "#45B376" },
          { val: st.neutral, color: "#94A3B8" },
          { val: st.mixed, color: "#F59E0B" },
          { val: st.negative, color: "#E14B4B" },
        ]
          .map((seg) => {
            const sh = (seg.val / total) * plotH;
            curY -= sh;
            return `<rect x="${x.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${sh.toFixed(1)}" fill="${seg.color}"/>`;
          })
          .join("");
        const shortName = st.site.length > 9 ? st.site.slice(0, 8) + "…" : st.site;
        return `${segs}<text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="#64748b">${esc(shortName)}</text>`;
      })
      .join("");

    return `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="192" aria-label="Regional Sentiment Stacked Bar">
        <text x="28" y="${padT + 8}" text-anchor="end" font-size="10" fill="#64748b">100%</text>
        <text x="28" y="${padT + plotH / 2 + 4}" text-anchor="end" font-size="10" fill="#64748b">50%</text>
        <text x="28" y="${padT + plotH}" text-anchor="end" font-size="10" fill="#64748b">0%</text>
        ${bars}
      </svg>`;
  }

  // --- Views ---
  async function renderOverview() {
    const q = new URLSearchParams({
      period: state.filters.period,
      site: state.filters.site,
      channel: state.filters.channel,
      product_id: state.filters.product_id,
    });
    const data = await apiFetch(`/api/overview?${q.toString()}`);
    state.overview = data;
    syncFilterDropdowns(data.filter_options);
    updateSidebarBadges(data);

    const u = data.units;
    const nps = data.survey_nps || {};
    const evalM = data.evaluation || {};
    const themes = (data.theme_metrics || []).slice(0, 6);

    const tilePalette = [
      { bg: "#4F7CF6", fg: "#FFFFFF" },
      { bg: "#6F94F8", fg: "#FFFFFF" },
      { bg: "#96B2FA", fg: "#0F172A" },
      { bg: "#BFD0FC", fg: "#0F172A" },
      { bg: "#D8E3FE", fg: "#0F172A" },
      { bg: "#E9EFFD", fg: "#0F172A" },
    ];

    const root = document.getElementById("viewRoot");
    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top"><span>Eligible Items (DAT-06)</span><span>🛡</span></div>
          <div class="kpi-value-row">
            <span class="kpi-value">${u.item_count}</span>
            <span class="kpi-denom">items</span>
            <span class="kpi-delta delta-pos">${u.reviewed_coverage_pct}% reviewed</span>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>Distinct Cases</span><span>↗</span></div>
          <div class="kpi-value-row">
            <span class="kpi-value">${u.known_case_count}</span>
            <span class="kpi-denom">cases</span>
            <span class="kpi-delta delta-neu">separated unit</span>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>Known Customers</span><span>👥</span></div>
          <div class="kpi-value-row">
            <span class="kpi-value">${u.known_customer_count}</span>
            <span class="kpi-denom">accounts</span>
            <span class="kpi-delta delta-neu">no auto-merge</span>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>Pending HITL Review</span><span>⏱</span></div>
          <div class="kpi-value-row">
            <span class="kpi-value">${u.needs_review_items}</span>
            <span class="kpi-denom">queue</span>
            <span class="kpi-delta delta-neu">${u.reviewed_items} done</span>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>Priority Flags (Rule)</span><span>⚠</span></div>
          <div class="kpi-value-row">
            <span class="kpi-value">${u.priority_flagged_items}</span>
            <span class="kpi-denom">alerts</span>
            <span class="kpi-delta delta-neg">ANL-05 active</span>
          </div>
        </div>
      </div>

      <div class="grid-3">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Sentiment Overview</h3>
              <div class="card-sub">Aspect-level (ABSA) · ${u.unknown_event_time_items} unknown date</div>
            </div>
            <div class="legend-inline">
              <span class="legend-dot"><i class="dot" style="background:#45B376"></i>Pos</span>
              <span class="legend-dot"><i class="dot" style="background:#94A3B8"></i>Neu</span>
              <span class="legend-dot"><i class="dot" style="background:#F59E0B"></i>Mix</span>
              <span class="legend-dot"><i class="dot" style="background:#E14B4B"></i>Neg</span>
            </div>
          </div>
          ${renderDonutSvg(data.sentiment_overview)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Daily Feedback Trend</h3>
              <div class="card-sub">Dated items (excludes unknown dates per DAT-07)</div>
            </div>
            <div class="legend-inline">
              <span class="legend-dot"><i class="dot" style="background:#3B5BDB"></i>Items</span>
              <span class="legend-dot"><i class="dot" style="background:#45B376"></i>Pos</span>
              <span class="legend-dot"><i class="dot" style="background:#E14B4B"></i>Neg</span>
            </div>
          </div>
          ${renderTrendSvg(data.trend_series)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Channel Volume</h3>
              <div class="card-sub">Controlled static CSV exports by channel</div>
            </div>
          </div>
          ${renderChannelBarSvg(data.channel_counts)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${data.regional_sentiment?.[0]?.mode === "channel" ? "Channel Sentiment Breakdown" : "Site / Regional Sentiment"}</h3>
              <div class="card-sub">100% stacked aspect sentiment by ${data.regional_sentiment?.[0]?.mode === "channel" ? "channel" : "site"}</div>
            </div>
            <div class="legend-inline">
              <span class="legend-dot"><i class="dot" style="background:#45B376"></i>Pos</span>
              <span class="legend-dot"><i class="dot" style="background:#E14B4B"></i>Neg</span>
            </div>
          </div>
          ${renderRegionalStackedSvg(data.regional_sentiment)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Top Themes</h3>
              <div class="card-sub">Click any theme to inspect source evidence</div>
            </div>
            <button class="btn btn-sm" id="btnViewEvidenceTop">View evidence →</button>
          </div>
          <div class="themes-tile-grid">
            ${themes
              .map((t, idx) => {
                const pal = tilePalette[idx] || tilePalette[tilePalette.length - 1];
                return `
                  <button class="theme-tile" data-theme="${esc(t.theme_id)}" style="background:${pal.bg};color:${pal.fg};">
                    <div class="theme-tile-name">${esc(t.theme_label)}</div>
                    <div class="theme-tile-count">${t.item_count} <span style="font-weight:400;font-size:11px;">(${t.item_share_pct}%)</span></div>
                  </button>`;
              })
              .join("")}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Survey NPS &amp; Benchmark (ANL-07)</h3>
              <div class="card-sub">Computed strictly from survey rating fields</div>
            </div>
            <span class="badge b-blue">Deterministic SQL</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
            <div style="background:var(--bg-subtle);padding:12px;border-radius:10px;">
              <div style="font-size:11.5px;color:var(--text-muted);">Survey NPS (${nps.valid_responses || 0} ratings)</div>
              <div style="font-size:24px;font-weight:700;margin-top:4px;">${nps.available ? nps.nps_score : "N/A"}</div>
              <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">
                P:${nps.promoters || 0} · Pass:${nps.passives || 0} · D:${nps.detractors || 0}
              </div>
            </div>
            <div style="background:var(--bg-subtle);padding:12px;border-radius:10px;">
              <div style="font-size:11.5px;color:var(--text-muted);">NLP Baseline Eval</div>
              <div style="font-size:14px;font-weight:700;margin-top:6px;">AT-01 Theme F1: ${evalM.at01_theme_macro_f1 ?? "N/A"}</div>
              <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">AT-03 Safety Recall: ${evalM.at03_safety_recall ?? "N/A"}</div>
            </div>
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);border-top:1px solid var(--border);padding-top:10px;">
            Tuân thủ <strong>ANL-07 &amp; EX-04</strong>: Sentiment không bao giờ được quy đổi thành NPS; hệ thống chỉ ghi nhận chủ đề &amp; cáo buộc, không tự kết luận nguyên nhân gốc rễ.
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll(".theme-tile").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.theme_id = btn.dataset.theme;
        state.filters.page = 1;
        switchView("explorer");
      });
    });
    const evBtn = document.getElementById("btnViewEvidenceTop");
    if (evBtn) evBtn.addEventListener("click", () => switchView("explorer"));
  }

  async function renderExplorer(priorityOnly = false) {
    if (!state.overview) {
      const ov = await apiFetch("/api/overview");
      state.overview = ov;
      syncFilterDropdowns(ov.filter_options);
    }
    const q = new URLSearchParams({
      period: state.filters.period,
      channel: state.filters.channel,
      site: state.filters.site,
      product_id: state.filters.product_id,
      theme_id: state.filters.theme_id,
      sentiment: state.filters.sentiment,
      priority_only: priorityOnly ? "true" : "false",
      q: state.filters.q,
      page: String(state.filters.page),
      page_size: "20",
    });
    const data = await apiFetch(`/api/explorer?${q.toString()}`);

    const root = document.getElementById("viewRoot");
    root.innerHTML = `
      ${priorityOnly ? `<div class="rfp-banner"><span><strong>ANL-05 Priority &amp; Allegations:</strong> Hiển thị các phản hồi có gắn cờ an toàn / gián đoạn dịch vụ theo luật từ khóa (không bị tắt bởi model confidence).</span></div>` : ""}
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${priorityOnly ? "Priority Flagged & Allegations" : "Source-Cited Feedback Explorer"}</h3>
            <div class="card-sub">Tìm thấy <strong>${data.total}</strong> bản ghi hợp lệ theo phân quyền hiện tại (${esc(state.role)})</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="expSearchInput" class="input-ctrl" placeholder="Tìm từ khóa, record_id, case_id..." value="${esc(state.filters.q)}" style="width:230px;" />
            <select id="expThemeSelect" class="filter-select">
              <option value="all">All Themes</option>
              ${Object.entries(THEME_LABELS).map(([k, v]) => `<option value="${k}" ${state.filters.theme_id === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
            </select>
            <select id="expSentSelect" class="filter-select">
              <option value="all">All Sentiments</option>
              ${["positive", "neutral", "mixed", "negative"].map((s) => `<option value="${s}" ${state.filters.sentiment === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
            <button class="btn btn-primary btn-sm" id="btnExpSearch">Tìm kiếm</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Record / Case</th>
                <th>Channel · Site</th>
                <th>Attribution</th>
                <th>Themes &amp; Sentiment</th>
                <th>Evidence Span</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${data.items.map((it) => `
                <tr>
                  <td>
                    <div style="font-weight:600;">${esc(it.record_id)}</div>
                    <div style="font-size:11px;color:var(--text-muted);">${esc(it.case_id)} · ${esc(it.product_id)}</div>
                  </td>
                  <td>
                    <div>${esc(it.channel)}</div>
                    <div style="font-size:11px;color:var(--text-muted);">${esc(it.site)} · ${esc(String(it.event_time).slice(0, 10))}</div>
                  </td>
                  <td><span class="badge b-neu">${esc(it.attribution_type)}</span></td>
                  <td>
                    ${(it.aspects || []).map((a) => `<div style="margin-bottom:3px;">${esc(a.theme_label)} ${sentimentBadge(a.sentiment)}</div>`).join("") || "<span class='badge b-neu'>uncategorized</span>"}
                    ${it.priority_flag ? `<span class="badge b-neg">PRIORITY: ${esc(formatKw(it.priority_keywords))}</span>` : ""}
                  </td>
                  <td style="max-width:340px;">${esc((it.aspects?.[0]?.evidence_span) || it.text_preview)}</td>
                  <td><span class="badge ${it.label_stage === "reviewed" ? "b-pos" : it.label_stage === "rejected" ? "b-neg" : "b-blue"}">${esc(it.label_stage)}</span></td>
                  <td><button class="btn btn-sm btn-inspect" data-id="${esc(it.record_id)}">Chi tiết</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
          <span style="font-size:12px;color:var(--text-muted);">Trang ${data.page} / ${Math.max(1, Math.ceil(data.total / data.page_size))}</span>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-sm" id="btnPrevPage" ${data.page <= 1 ? "disabled" : ""}>← Trước</button>
            <button class="btn btn-sm" id="btnNextPage" ${data.page * data.page_size >= data.total ? "disabled" : ""}>Sau →</button>
          </div>
        </div>
      </div>
    `;

    const triggerExpFilter = () => {
      state.filters.q = document.getElementById("expSearchInput").value;
      state.filters.theme_id = document.getElementById("expThemeSelect").value;
      state.filters.sentiment = document.getElementById("expSentSelect").value;
      state.filters.page = 1;
      renderExplorer(priorityOnly);
    };
    document.getElementById("btnExpSearch").addEventListener("click", triggerExpFilter);
    document.getElementById("expThemeSelect").addEventListener("change", triggerExpFilter);
    document.getElementById("expSentSelect").addEventListener("change", triggerExpFilter);
    document.getElementById("expSearchInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") triggerExpFilter();
    });
    document.getElementById("btnPrevPage").addEventListener("click", () => {
      if (state.filters.page > 1) { state.filters.page--; renderExplorer(priorityOnly); }
    });
    document.getElementById("btnNextPage").addEventListener("click", () => {
      state.filters.page++; renderExplorer(priorityOnly);
    });
    root.querySelectorAll(".btn-inspect").forEach((b) =>
      b.addEventListener("click", () => openEvidenceDrawer(b.dataset.id))
    );
  }

  async function renderThemes() {
    const [data, provData] = await Promise.all([
      state.overview ? Promise.resolve(state.overview) : apiFetch("/api/overview"),
      apiFetch("/api/ai/providers"),
    ]);
    const themes = data.theme_metrics || [];
    const ev = data.evaluation || {};
    const perThemeF1 = ev.at01_per_theme_f1 || {};
    const providers = provData.providers || [];

    document.getElementById("viewRoot").innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Themes &amp; Aspect Sentiment Breakdown (ANL-02, ANL-03)</h3>
            <div class="card-sub">Multi-label theme share có thể vượt 100% (DAT-06). Model: ${esc(data.batch_meta?.model_version)}</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Theme</th>
                <th>Items (Share %)</th>
                <th>Distinct Cases</th>
                <th>Pos / Neu / Mix / Neg</th>
                <th>AT-01 F1 (Baseline)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${themes.map((t) => {
                const sb = t.sentiment_breakdown || {};
                return `
                  <tr>
                    <td><strong>${esc(t.theme_label)}</strong><div style="font-size:11px;color:var(--text-muted);">${esc(t.theme_id)}</div></td>
                    <td><strong>${t.item_count}</strong> (${t.item_share_pct}%)</td>
                    <td>${t.case_count}</td>
                    <td>
                      <span class="badge b-pos">${sb.positive || 0}</span>
                      <span class="badge b-neu">${sb.neutral || 0}</span>
                      <span class="badge b-mix">${sb.mixed || 0}</span>
                      <span class="badge b-neg">${sb.negative || 0}</span>
                    </td>
                    <td>${perThemeF1[t.theme_id] ?? "—"}</td>
                    <td><button class="btn btn-sm btn-drill-theme" data-theme="${esc(t.theme_id)}">Xem bằng chứng →</button></td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Local-First &amp; Pluggable AI Providers (ANL-01)</h3>
              <div class="card-sub">Hỗ trợ chạy offline (Lexicon / Ollama / Colab PhoBERT) hoặc API ngoài</div>
            </div>
          </div>
          ${providers.map((p) => `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--border);gap:10px;">
              <div>
                <div style="font-weight:600;">${esc(p.name)}</div>
                <div style="font-size:11.5px;color:var(--text-muted);">${esc(p.description)}</div>
              </div>
              <span class="badge ${p.available ? "b-pos" : "b-neu"}">${p.available ? "ONLINE" : "OFFLINE / UNCONFIGURED"}</span>
            </div>
          `).join("")}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Live Vietnamese ABSA &amp; Priority Sandbox</h3>
              <div class="card-sub">Thử nghiệm tách khía cạnh, xử lý phủ định (VN-01) &amp; quét cờ an toàn (ANL-05)</div>
            </div>
          </div>
          <textarea id="aiSandboxInput" class="input-ctrl" rows="3" style="width:100%;margin-bottom:10px;" placeholder="Nhập phản hồi tiếng Việt... (VD: Motor ABB bị nóng bất thường và mùi khét nhưng kỹ thuật hỗ trợ rất nhiệt tình)">Motor ABB bị nóng bất thường và có mùi khét nhưng đội kỹ thuật hỗ trợ rất nhiệt tình, giao hàng không chậm.</textarea>
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;">
            <select id="aiProviderSelect" class="filter-select" style="flex:1;">
              ${providers.map((p) => `<option value="${esc(p.id)}" ${p.available ? "" : "disabled"}>${esc(p.name)} ${p.available ? "" : "(Offline)"}</option>`).join("")}
            </select>
            <button class="btn btn-primary btn-sm" id="btnRunAiSandbox">Phân tích ngay</button>
          </div>
          <div id="aiSandboxResult" style="background:var(--bg-subtle);padding:12px;border-radius:8px;font-size:12.5px;">Nhấn "Phân tích ngay" để chạy bộ phân loại thực tế...</div>
        </div>
      </div>
    `;
    document.querySelectorAll(".btn-drill-theme").forEach((b) =>
      b.addEventListener("click", () => {
        state.filters.theme_id = b.dataset.theme;
        switchView("explorer");
      })
    );
    document.getElementById("btnRunAiSandbox").addEventListener("click", async () => {
      const text = document.getElementById("aiSandboxInput").value;
      const provider_id = document.getElementById("aiProviderSelect").value;
      try {
        const res = await apiFetch("/api/ai/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, provider_id }),
        });
        document.getElementById("aiSandboxResult").innerHTML = `
          <div style="margin-bottom:6px;">
            <strong>Model:</strong> ${esc(res.model_version)} ·
            ${res.priority_flag ? `<span class="badge b-neg">PRIORITY: ${esc(formatKw(res.priority_keywords))}</span>` : `<span class="badge b-pos">NO SAFETY FLAG</span>`}
          </div>
          ${(res.aspects || []).map((a) => `
            <div style="margin-top:4px;">• <strong>${esc(a.theme_label)}</strong> ${sentimentBadge(a.sentiment)} <span style="color:var(--text-muted);">(${a.confidence})</span> — "${esc(a.evidence_span)}"</div>
          `).join("") || "<div style='color:var(--text-muted);'>Không khớp chủ đề nào (needs_review).</div>"}
        `;
      } catch (err) {
        showToast(`Lỗi AI Sandbox: ${err.message}`);
      }
    });
  }

  async function renderReviewQueue() {
    const data = await apiFetch("/api/review/queue?mode=needs_review&limit=25");
    const root = document.getElementById("viewRoot");
    root.innerHTML = `
      <div class="rfp-banner">
        <span><strong>Human-in-the-Loop Gate (INS-08):</strong> Mọi chỉnh sửa nhãn (Edit/Reject) đều yêu cầu lý do bắt buộc, lưu vết vào Audit Trail, tự động supersede báo cáo cũ và <strong>không tự động retrain mô hình</strong>.</span>
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Hàng đợi Staff Review</h3>
            <div class="card-sub">Đang chờ duyệt: <strong>${data.total_matching}</strong> bản ghi (ưu tiên cờ cảnh báo trước)</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input id="reviewerNameInput" class="input-ctrl" value="VoC_Reviewer_SongNhat" placeholder="Tên người duyệt" />
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px;">
          ${data.items.slice(0, 12).map((it) => {
            const asp = (it.aspects || [])[0] || { theme_id: "product_quality", sentiment: "neutral", evidence_span: "" };
            return `
              <div style="border:1px solid var(--border);border-radius:10px;padding:14px;background:#fafcff;" data-card="${esc(it.record_id)}">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                  <div>
                    <strong>${esc(it.record_id)}</strong> · <span style="color:var(--text-muted);">${esc(it.channel)} · ${esc(it.site)} · ${esc(it.attribution_type)}</span>
                    ${it.priority_flag ? `<span class="badge b-neg">PRIORITY: ${esc(formatKw(it.priority_keywords))}</span>` : ""}
                  </div>
                  <span class="badge b-mix">${esc(it.uncertainty_reason || "needs_review")}</span>
                </div>
                <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:13px;">
                  ${highlightSpan(it.full_text, asp.evidence_span)}
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                  <select class="filter-select rev-theme" data-id="${esc(it.record_id)}">
                    ${Object.entries(THEME_LABELS).map(([k, v]) => `<option value="${k}" ${asp.theme_id === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                  <select class="filter-select rev-sent" data-id="${esc(it.record_id)}">
                    ${["positive", "neutral", "mixed", "negative"].map((s) => `<option value="${s}" ${asp.sentiment === s ? "selected" : ""}>${s}</option>`).join("")}
                  </select>
                  <input class="input-ctrl rev-reason" data-id="${esc(it.record_id)}" placeholder="Lý do chỉnh sửa / loại bỏ (bắt buộc nếu Edit/Reject)" style="flex:1;min-width:220px;" />
                  <button class="btn btn-sm btn-ok btn-rev-act" data-id="${esc(it.record_id)}" data-dec="approve">✓ Approve</button>
                  <button class="btn btn-sm btn-warn btn-rev-act" data-id="${esc(it.record_id)}" data-dec="edit">✎ Edit</button>
                  <button class="btn btn-sm btn-danger btn-rev-act" data-id="${esc(it.record_id)}" data-dec="reject">✕ Reject</button>
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>
    `;

    root.querySelectorAll(".btn-rev-act").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const rid = btn.dataset.id;
        const dec = btn.dataset.dec;
        const reviewer = document.getElementById("reviewerNameInput").value.trim() || "VoC_Staff";
        const newTheme = root.querySelector(`.rev-theme[data-id="${rid}"]`).value;
        const newSent = root.querySelector(`.rev-sent[data-id="${rid}"]`).value;
        const reason = root.querySelector(`.rev-reason[data-id="${rid}"]`).value;
        try {
          await apiFetch("/api/review/decision", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              record_id: rid,
              decision: dec,
              reviewer,
              new_theme_id: newTheme,
              new_sentiment: newSent,
              reason,
            }),
          });
          showToast(`Đã ${dec.toUpperCase()} bản ghi ${rid}`);
          await renderReviewQueue();
          const ov = await apiFetch("/api/overview");
          updateSidebarBadges(ov);
        } catch (err) {
          showToast(`Lỗi: ${err.message}`);
        }
      });
    });
  }

  async function renderIntake() {
    const data = await apiFetch("/api/intake");
    const cov = data.coverage || {};
    const recList = cov.reconciliation || [];

    document.getElementById("viewRoot").innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Batch Reconciliation (DAT-02)</h3>
              <div class="card-sub">Batch: ${esc(cov.batch_id)} · Mode: ${esc(cov.load_mode)} · Stale: ${cov.is_stale ? "YES" : "NO"}</div>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Source File</th><th>Expected</th><th>Accepted</th><th>Quarantined</th><th>Status</th></tr></thead>
              <tbody>
                ${recList.map((r) => `
                  <tr>
                    <td><strong>${esc(r.source_file)}</strong></td>
                    <td>${r.rows_expected}</td>
                    <td>${r.rows_accepted}</td>
                    <td>${r.rows_quarantined}</td>
                    <td><span class="badge b-pos">${esc(r.status)}</span></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Controlled CSV Batch Validator (EX-01)</h3>
              <div class="card-sub">Kiểm tra schema tĩnh UTF-8 CSV qua Python Core Validator</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <select id="intakeSchema" class="filter-select">
              <option value="service_case_feedback">service_case_feedback</option>
              <option value="curated_correspondence">curated_correspondence</option>
              <option value="survey_response">survey_response</option>
            </select>
            <input type="file" id="intakeCsvFile" accept=".csv" class="input-ctrl" />
            <button class="btn btn-sm" id="btnValidateCsv">Kiểm định CSV</button>
            <button class="btn btn-primary btn-sm" id="btnIngestCsv">Nạp &amp; Chạy Pipeline 5-Layer</button>
          </div>
          <pre id="intakeValidationResult" style="background:var(--bg-subtle);padding:12px;border-radius:8px;font-size:12px;max-height:180px;overflow:auto;margin:0;">Chọn tệp CSV (ví dụ data/sample/service_case_feedback.csv) để kiểm định hoặc nạp batch...</pre>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Quarantine Queue (${data.quarantine_count} rows)</h3>
            <div class="card-sub">Bản ghi bị từ chối hoặc vượt ngưỡng ký tự không bị cắt cụt ngầm (DAT-03)</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Source</th><th>Record ID</th><th>Reason</th><th>Raw Preview</th></tr></thead>
            <tbody>
              ${(data.quarantine_rows || []).map((q) => `
                <tr>
                  <td>${esc(q._source_file)}</td>
                  <td>${esc(q.record_id || "MISSING")}</td>
                  <td><span class="badge b-neg">${esc(q.quarantine_reason || q.reason || "invalid")}</span></td>
                  <td style="max-width:420px;">${esc((q.text || "").slice(0, 140))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const runIntakeAction = async (endpoint, msgOk) => {
      const fileInput = document.getElementById("intakeCsvFile");
      const schema = document.getElementById("intakeSchema").value;
      if (!fileInput.files.length) {
        showToast("Vui lòng chọn file CSV trước.");
        return;
      }
      const fd = new FormData();
      fd.append("schema", schema);
      fd.append("file", fileInput.files[0]);
      try {
        const res = await apiFetch(endpoint, { method: "POST", body: fd });
        document.getElementById("intakeValidationResult").textContent = JSON.stringify(res, null, 2);
        showToast(msgOk);
      } catch (err) {
        showToast(`Lỗi: ${err.message}`);
      }
    };
    document.getElementById("btnValidateCsv").addEventListener("click", () =>
      runIntakeAction("/api/intake/validate", "Kiểm định CSV hoàn tất!")
    );
    document.getElementById("btnIngestCsv").addEventListener("click", () =>
      runIntakeAction("/api/intake/ingest", "Đã nạp batch qua Pipeline 5-Layer!")
    );
  }

  async function renderReports() {
    const [repData, actData] = await Promise.all([apiFetch("/api/reports"), apiFetch("/api/actions")]);
    const reports = repData.reports || [];
    const bundle = repData.latest_bundle || {};
    const claims = bundle.claims || [];
    const actions = actData.actions || [];

    document.getElementById("viewRoot").innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Report Registry &amp; Approval Workflow (INS-05)</h3>
            <div class="card-sub">Phê duyệt báo cáo yêu cầu Named Owner. Mọi chỉnh sửa nhãn sẽ tự động chuyển trạng thái cũ thành superseded.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="btn btn-sm" href="/api/reports/export?format=md" target="_blank">⬇ Markdown</a>
            <a class="btn btn-sm" href="/api/reports/export?format=csv" target="_blank">⬇ Claims CSV</a>
            <button class="btn btn-primary btn-sm" id="btnGenReport">+ Tạo báo cáo mới</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Report ID</th><th>Snapshot</th><th>Status</th><th>Owner</th><th>Updated</th><th>Transition</th></tr></thead>
            <tbody>
              ${reports.map((r) => `
                <tr>
                  <td><strong>${esc(r.report_id)}</strong></td>
                  <td>${esc(r.snapshot_id)}</td>
                  <td><span class="badge ${r.status === "approved" ? "b-pos" : r.status === "superseded" ? "b-neg" : "b-mix"}">${esc(r.status)}</span></td>
                  <td>${esc(r.named_owner || "—")}</td>
                  <td>${esc(r.updated_at)}</td>
                  <td>
                    <button class="btn btn-sm btn-ok btn-rpt-approve" data-id="${esc(r.report_id)}">Approve</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Source-Cited Claims (${bundle.report_id || "N/A"})</h3>
              <div class="card-sub">Mỗi nhận định gắn trực tiếp với record_id và trích đoạn gốc (INS-02)</div>
            </div>
          </div>
          ${claims.map((c) => `
            <div style="border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:10px;background:#fafcff;">
              <div style="font-size:11.5px;font-weight:700;color:var(--accent-blue);">${esc(c.claim_id)} · ${esc(c.claim_type)}</div>
              <div style="margin:4px 0 8px;">${esc(c.statement)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${(c.evidence_links || []).map((e) => `<button class="btn btn-sm btn-open-ev" data-id="${esc(e.record_id)}">🔗 ${esc(e.record_id)} (${esc(e.sentiment)})</button>`).join("")}
              </div>
            </div>
          `).join("")}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Internal Action Register (INS-06, EX-03)</h3>
              <div class="card-sub">Đề xuất cải tiến nội bộ — không ghi ngược vào CRM</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
            <input id="actProposal" class="input-ctrl" placeholder="Đề xuất hành động nội bộ..." style="flex:1;min-width:180px;" />
            <input id="actOwner" class="input-ctrl" placeholder="Owner" value="Service_Lead" style="width:110px;" />
            <input id="actEvId" class="input-ctrl" placeholder="record_id" value="REC_CORR_00005" style="width:130px;" />
            <button class="btn btn-primary btn-sm" id="btnAddAction">Thêm</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Proposal</th><th>Owner</th><th>Status</th></tr></thead>
              <tbody>
                ${actions.map((a) => `
                  <tr>
                    <td>${esc(a.action_id)}</td>
                    <td>${esc(a.title || a.proposal)}<div style="font-size:11px;color:var(--text-muted);">Evidence: ${esc((a.evidence_record_ids || [a.evidence_record_id]).filter(Boolean).join(", "))}</div></td>
                    <td>${esc(a.owner)}</td>
                    <td>
                      <span class="badge b-blue">${esc(a.status)}</span>
                      <div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap;">
                        <button class="btn btn-sm btn-act-step" data-id="${esc(a.action_id)}" data-dec="accepted">Accept</button>
                        <button class="btn btn-sm btn-act-step" data-id="${esc(a.action_id)}" data-dec="implemented">Done</button>
                      </div>
                    </td>
                  </tr>
                `).join("") || "<tr><td colspan='4' style='color:var(--text-muted);'>Chưa có đề xuất hành động nào.</td></tr>"}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById("btnGenReport").addEventListener("click", async () => {
      try {
        await apiFetch("/api/reports/generate", { method: "POST" });
        showToast("Đã tổng hợp báo cáo mới từ dữ liệu SQLite!");
        renderReports();
      } catch (err) {
        showToast(`Lỗi: ${err.message}`);
      }
    });
    document.querySelectorAll(".btn-rpt-approve").forEach((b) =>
      b.addEventListener("click", async () => {
        try {
          await apiFetch(`/api/reports/${b.dataset.id}/transition`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "approved", named_owner: "VoC_Lead_SongNhat", reason: "Approved via Insight Workspace" }),
          });
          showToast(`Đã Approve báo cáo ${b.dataset.id}`);
          renderReports();
        } catch (err) {
          showToast(`Lỗi: ${err.message}`);
        }
      })
    );
    document.querySelectorAll(".btn-open-ev").forEach((b) =>
      b.addEventListener("click", () => openEvidenceDrawer(b.dataset.id))
    );
    document.getElementById("btnAddAction").addEventListener("click", async () => {
      try {
        await apiFetch("/api/actions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            theme_id: "product_quality",
            proposal: document.getElementById("actProposal").value,
            owner: document.getElementById("actOwner").value,
            evidence_record_id: document.getElementById("actEvId").value,
          }),
        });
        showToast("Đã ghi nhận đề xuất hành động nội bộ!");
        renderReports();
      } catch (err) {
        showToast(`Lỗi: ${err.message}`);
      }
    });
    document.querySelectorAll(".btn-act-step").forEach((b) =>
      b.addEventListener("click", async () => {
        try {
          await apiFetch(`/api/actions/${b.dataset.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ decision: b.dataset.dec }),
          });
          showToast(`Đã cập nhật trạng thái action -> ${b.dataset.dec}`);
          renderReports();
        } catch (err) {
          showToast(`Lỗi: ${err.message}`);
        }
      })
    );
  }

  async function renderGovernance() {
    const data = await apiFetch("/api/governance");
    document.getElementById("viewRoot").innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Ranh giới loại trừ tuyệt đối (EX-01 → EX-06)</h3>
              <div class="card-sub">Khóa cứng ở tầng kiến trúc theo RFP SongNhat AI-12</div>
            </div>
          </div>
          ${(data.exclusions || []).map((ex) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);">
              <div><strong>${esc(ex.code)}</strong> — ${esc(ex.title)}</div>
              <span class="badge b-pos">ENFORCED</span>
            </div>
          `).join("")}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Taxonomy v0.1 &amp; Priority Rules</h3>
              <div class="card-sub">Danh mục chủ đề đã ký duyệt (configs/taxonomy_v0.1.csv)</div>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Theme Name</th><th>Mandatory</th><th>Exclusions</th></tr></thead>
              <tbody>
                ${(data.taxonomy || []).map((t) => `
                  <tr>
                    <td><strong>${esc(t.theme_id)}</strong></td>
                    <td>${esc(t.theme_name)}</td>
                    <td><span class="badge ${t.mandatory === "yes" ? "b-blue" : "b-neu"}">${esc(t.mandatory)}</span></td>
                    <td>${esc(t.exclusions)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Audit Trail Log (reviewer_corrections.jsonl)</h3>
            <div class="card-sub">Lưu vết bất biến mọi quyết định chỉnh sửa của Staff Reviewer</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Record</th><th>Reviewer</th><th>Change</th><th>Reason</th></tr></thead>
            <tbody>
              ${(data.audit_trail || []).map((a) => `
                <tr>
                  <td>${esc(a.corrected_at)}</td>
                  <td><strong>${esc(a.record_id)}</strong></td>
                  <td>${esc(a.reviewer)}</td>
                  <td>${esc(a.old_theme)} (${esc(a.old_sentiment)}) → <strong>${esc(a.new_theme)} (${esc(a.new_sentiment)})</strong></td>
                  <td>${esc(a.reason)}</td>
                </tr>
              `).join("") || "<tr><td colspan='5' style='color:var(--text-muted);'>Chưa có nhật ký chỉnh sửa nào.</td></tr>"}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  async function openEvidenceDrawer(recordId) {
    try {
      const it = await apiFetch(`/api/item/${encodeURIComponent(recordId)}`);
      document.getElementById("drawerRecordId").textContent = it.record_id;
      const asp = (it.aspects || [])[0];
      document.getElementById("drawerBody").innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;margin-bottom:14px;background:var(--bg-subtle);padding:12px;border-radius:8px;">
          <div><strong>Case ID:</strong> ${esc(it.case_id)}</div>
          <div><strong>Customer ID:</strong> ${esc(it.customer_id)}</div>
          <div><strong>Channel:</strong> ${esc(it.channel)}</div>
          <div><strong>Site:</strong> ${esc(it.site)}</div>
          <div><strong>Author Role:</strong> ${esc(it.author_role)}</div>
          <div><strong>Attribution:</strong> ${esc(it.attribution_type)}</div>
          <div><strong>Event Time:</strong> ${esc(it.event_time)}</div>
          <div><strong>Stage:</strong> ${esc(it.label_stage)}</div>
        </div>
        <div style="font-weight:600;margin-bottom:6px;">Văn bản gốc đã che PII (kèm trích đoạn bằng chứng):</div>
        <div style="border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:14px;background:#fff;">
          ${highlightSpan(it.full_text, asp ? asp.evidence_span : "")}
        </div>
        <div style="font-weight:600;margin-bottom:6px;">Phân loại khía cạnh (ABSA):</div>
        ${(it.aspects || []).map((a) => `
          <div style="border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:8px;">
            <div><strong>${esc(a.theme_label)}</strong> ${sentimentBadge(a.sentiment)} <span style="font-size:11px;color:var(--text-muted);">span [${a.span_start}:${a.span_end}]</span></div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">"${esc(a.evidence_span)}"</div>
          </div>
        `).join("") || "<div style='color:var(--text-muted);'>Không có nhãn khía cạnh.</div>"}
      `;
      document.getElementById("evidenceDrawer").classList.add("open");
    } catch (err) {
      showToast(`Không thể mở chi tiết: ${err.message}`);
    }
  }

  async function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll(".nav-item").forEach((el) => {
      el.classList.toggle("active", el.dataset.view === viewName);
    });
    document.getElementById("pageTitle").textContent = VIEW_TITLES[viewName] || "Overview";
    document.getElementById("globalFilterBar").style.display =
      viewName === "overview" || viewName === "explorer" ? "flex" : "none";

    try {
      if (viewName === "overview") await renderOverview();
      else if (viewName === "explorer") await renderExplorer(false);
      else if (viewName === "themes") await renderThemes();
      else if (viewName === "review") await renderReviewQueue();
      else if (viewName === "priority") await renderExplorer(true);
      else if (viewName === "intake") await renderIntake();
      else if (viewName === "reports") await renderReports();
      else if (viewName === "governance") await renderGovernance();
    } catch (err) {
      document.getElementById("viewRoot").innerHTML =
        `<div class="card" style="color:#b91c1c;">Lỗi tải dữ liệu: ${esc(err.message)}</div>`;
    }
  }

  // Event wiring
  document.querySelectorAll(".nav-item").forEach((btn) =>
    btn.addEventListener("click", () => switchView(btn.dataset.view))
  );

  document.getElementById("roleSelect").addEventListener("change", (e) => {
    state.role = e.target.value;
    showToast(`Đã chuyển vai trò sang: ${state.role}`);
    switchView(state.view);
  });

  function applyGlobalFilters() {
    state.filters.period = document.getElementById("filterPeriod").value;
    state.filters.site = document.getElementById("filterSite").value;
    state.filters.channel = document.getElementById("filterChannel").value;
    state.filters.product_id = document.getElementById("filterProduct").value;
    state.filters.page = 1;
    switchView(state.view);
  }

  document.getElementById("btnApplyFilters").addEventListener("click", applyGlobalFilters);
  ["filterPeriod", "filterSite", "filterChannel", "filterProduct"].forEach((id) => {
    document.getElementById(id).addEventListener("change", applyGlobalFilters);
  });

  document.getElementById("btnResetFilters").addEventListener("click", () => {
    state.filters = { period: "all", site: "all", channel: "all", product_id: "all", theme_id: "all", sentiment: "all", q: "", page: 1 };
    document.getElementById("filterPeriod").value = "all";
    document.getElementById("filterSite").value = "all";
    document.getElementById("filterChannel").value = "all";
    document.getElementById("filterProduct").value = "all";
    switchView(state.view);
  });

  document.getElementById("btnRefreshTop").addEventListener("click", () => switchView(state.view));
  document.getElementById("btnGoReports").addEventListener("click", () => switchView("reports"));
  document.getElementById("btnOpenExplorer").addEventListener("click", () => switchView("explorer"));
  document.getElementById("btnExportJson").addEventListener("click", () => {
    window.open("/api/reports/export?format=json", "_blank");
  });
  document.getElementById("btnCloseDrawer").addEventListener("click", () => {
    document.getElementById("evidenceDrawer").classList.remove("open");
  });
  document.getElementById("evidenceDrawer").addEventListener("click", (e) => {
    if (e.target.id === "evidenceDrawer") e.target.classList.remove("open");
  });

  // Boot
  switchView("overview");
})();
