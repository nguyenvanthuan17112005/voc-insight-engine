const ROUTE_META = {
  "/employee/intake": { code: "01_INTAKE", order: 1, title: "Tiếp nhận & Vòng đời dữ liệu" },
  "/employee/classification": { code: "02_CLASSIFY", order: 2, title: "Phân loại chủ đề & Cảm xúc" },
  "/employee/measurement": { code: "03_MEASURE", order: 3, title: "Đo lường, Xu hướng & SEC 04" },
  "/employee/reports": { code: "04_REPORTS", order: 4, title: "Báo cáo 3 khối & Kiểm duyệt" },
  "/employee/review": { code: "05_REVIEW", order: 5, title: "Hàng đợi & Sổ hành động" },
  "/employee/lexicon": { code: "06_LEXICON", order: 6, title: "Từ điển, Cờ ưu tiên & AI" },
  "/employee/compliance": { code: "07_RFP_MAP", order: 7, title: "Đối chiếu RFP & Quản trị" },
  "/customer": { code: "CUSTOMER_PORTAL", order: 99, title: "Cổng phản hồi Khách hàng" },
};

function getRouteMeta(route, item) {
  const base = ROUTE_META[route];
  if (base) return base;
  return {
    code: (item && item.workspace_code) || route || "OTHER",
    order: (item && item.workspace_order) || 90,
    title: (item && item.workspace_title) || route || "Khác",
  };
}

const complianceState = {
  status: "all",
  group: "all",
  route: "all",
  viewMode: "grouped",
  search: "",
  data: null,
};

function statusBadge(status) {
  if (status === "done") return '<span class="badge badge-status-approved">ĐÃ XONG</span>';
  if (status === "checked") return '<span class="badge badge-status-checked">ĐÃ CHECK</span>';
  if (status === "partial") return '<span class="badge badge-quarantine">MỘT PHẦN</span>';
  if (status === "out_of_scope") return '<span class="badge">NGOÀI PHẠM VI</span>';
  return '<span class="badge badge-status-rejected">CHƯA LÀM</span>';
}

function renderStatusControl(item) {
  const st = item.status || "pending";
  const meta = item.signoff_meta;
  const metaHtml =
    meta && meta.updated_by
      ? `<div class="subtitle mono" style="margin-top:4px; font-size:10px; color:var(--muted);">Bởi ${escapeHtml(meta.updated_by)}</div>`
      : "";
  return `
    <select class="compliance-status-select status-${escapeHtml(st)}" data-signoff-req="${escapeHtml(item.req_id)}" aria-label="Trạng thái ${escapeHtml(item.req_id)}">
      <option value="done" ${st === "done" ? "selected" : ""}>ĐÃ XONG</option>
      <option value="checked" ${st === "checked" ? "selected" : ""}>ĐÃ CHECK</option>
      <option value="partial" ${st === "partial" ? "selected" : ""}>MỘT PHẦN</option>
      <option value="pending" ${st === "pending" ? "selected" : ""}>CHƯA LÀM</option>
      <option value="out_of_scope" ${st === "out_of_scope" ? "selected" : ""}>NGOÀI PHẠM VI</option>
    </select>
    ${metaHtml}
  `;
}

function setStatusFilter(status) {
  complianceState.status = status;
  document.querySelectorAll("[data-cstatus]").forEach((el) => {
    el.classList.toggle("active", el.dataset.cstatus === status);
  });
  renderCompliance();
}

function setRouteFilter(route) {
  complianceState.route = route;
  const select = document.getElementById("c-route-filter");
  if (select) select.value = route;
  renderCompliance();
}

function renderPositionMap(payload) {
  const grid = document.getElementById("compliance-position-grid");
  if (!grid) return;
  const routes = payload.by_route || [];
  if (!routes.length) {
    grid.innerHTML = "";
    return;
  }
  grid.innerHTML = routes
    .map((r) => {
      const completed = (r.done || 0) + (r.checked || 0);
      const pct = r.total ? Math.round((completed * 100) / r.total) : 0;
      const activeClass = complianceState.route === r.route ? " active" : "";
      const checkedNote = r.checked ? ` • ${r.checked} đã check` : "";
      const pendingNote = r.pending ? ` • ${r.pending} chờ` : "";
      const partialNote = r.partial ? ` • ${r.partial} một phần` : "";
      return `
        <div class="position-card${activeClass}" data-pos-route="${escapeHtml(r.route)}" role="button" tabindex="0">
          <div class="position-card-head">
            <span class="badge badge-theme mono">${escapeHtml(r.code)}</span>
            <span class="mono position-card-count">${completed}/${r.total}</span>
          </div>
          <div class="position-card-title">${escapeHtml(r.title)}</div>
          <div class="position-progress">
            <div class="position-progress-bar" style="width:${pct}%;"></div>
          </div>
          <div class="position-card-foot">
            <span class="subtitle">${pct}% xong${checkedNote}${partialNote}${pendingNote}</span>
            <a class="position-open-link" href="${escapeHtml(r.route)}" onclick="event.stopPropagation();">Mở →</a>
          </div>
        </div>
      `;
    })
    .join("");

  grid.querySelectorAll("[data-pos-route]").forEach((card) => {
    const toggle = () => {
      const target = card.dataset.posRoute;
      setRouteFilter(complianceState.route === target ? "all" : target);
    };
    card.addEventListener("click", toggle);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggle();
      }
    });
  });
}

function renderItemRow(item, rfpAvailable) {
  const route = item.workspace_route || "/employee/intake";
  const meta = getRouteMeta(route, item);
  const sectionText = item.workspace_section || meta.title || "—";
  const filesHtml = (item.evidence_files || []).length
    ? `<div class="mono" style="font-size:11px; color:var(--cyan); margin-bottom:4px;">${item.evidence_files.map((f) => `<div>${escapeHtml(f)}</div>`).join("")}</div>`
    : "";
  const rfpLink = rfpAvailable
    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(item.rfp_anchor)}" target="_blank" rel="noopener">Xem RFP</a>`
    : "";
  return `
    <tr>
      <td class="mono" style="min-width: 96px; white-space: nowrap;"><strong>${escapeHtml(item.req_id)}</strong><br><span class="subtitle">${escapeHtml(item.owner_role)}</span></td>
      <td>
        <a href="${escapeHtml(route)}" class="badge badge-theme mono" style="text-decoration:none;">${escapeHtml(meta.code)}</a>
        <div class="subtitle mono" style="margin-top:4px; font-size:10px;">${escapeHtml(route)}</div>
      </td>
      <td>
        <div class="position-section-hint" style="margin-top:0;"><strong>${escapeHtml(sectionText)}</strong></div>
        <div class="subtitle" style="margin-top:2px; font-size:11px;">${escapeHtml(meta.title)}</div>
      </td>
      <td>${escapeHtml(item.summary)}</td>
      <td>${renderStatusControl(item)}</td>
      <td>${filesHtml}<span style="font-size:12px;">${escapeHtml(item.note)}</span></td>
      <td>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <a class="btn btn-ok btn-sm" href="${escapeHtml(route)}">Mở ${escapeHtml(meta.code)}</a>
          ${rfpLink}
          <button type="button" class="btn btn-secondary btn-sm" data-edit-req="${escapeHtml(item.req_id)}">Sửa</button>
        </div>
      </td>
    </tr>
  `;
}

function renderCompliance() {
  const payload = complianceState.data;
  if (!payload) return;

  const s = payload.summary;
  document.getElementById("c-total").textContent = s.total;
  document.getElementById("c-done").textContent = s.done;
  document.getElementById("c-partial").textContent = s.partial;
  document.getElementById("c-pending").textContent = s.pending;

  const rfpBtn = document.getElementById("btn-open-rfp");
  if (rfpBtn) {
    rfpBtn.classList.toggle("hidden", !s.rfp_available);
  }

  renderPositionMap(payload);

  const q = complianceState.search.trim().toLowerCase();
  const filtered = (payload.items || []).filter((item) => {
    if (complianceState.status !== "all" && item.status !== complianceState.status) return false;
    if (complianceState.group !== "all" && item.group !== complianceState.group) return false;
    if (complianceState.route !== "all" && item.workspace_route !== complianceState.route) return false;
    if (q) {
      const meta = getRouteMeta(item.workspace_route || "/employee/intake", item);
      const hay = `${item.req_id} ${meta.code} ${meta.title} ${item.workspace_section || ""} ${item.workspace_route || ""} ${item.summary} ${item.note} ${(item.evidence_files || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tbody = document.getElementById("compliance-table-body");
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Không có yêu cầu nào khớp bộ lọc.</td></tr>';
    return;
  }

  if (complianceState.viewMode === "grouped") {
    const groups = new Map();
    for (const item of filtered) {
      const route = item.workspace_route || "/employee/intake";
      if (!groups.has(route)) {
        groups.set(route, { route, meta: getRouteMeta(route, item), items: [] });
      }
      groups.get(route).items.push(item);
    }
    const sortedGroups = Array.from(groups.values()).sort(
      (a, b) => a.meta.order - b.meta.order || a.meta.code.localeCompare(b.meta.code)
    );
    tbody.innerHTML = sortedGroups
      .map((g) => {
        const doneCount = g.items.filter((i) => i.status === "done" || i.status === "checked").length;
        const headerRow = `
          <tr class="position-group-row">
            <td colspan="7">
              <div class="position-group-bar">
                <div>
                  <span class="badge badge-theme mono">${escapeHtml(g.meta.code)}</span>
                  <strong style="margin-left:8px;">${escapeHtml(g.meta.title)}</strong>
                  <span class="subtitle mono" style="margin-left:8px;">(${doneCount}/${g.items.length} đã xong)</span>
                </div>
                <a class="btn btn-secondary btn-sm" href="${escapeHtml(g.route)}">Đi tới ${escapeHtml(g.meta.code)} →</a>
              </div>
            </td>
          </tr>
        `;
        return headerRow + g.items.map((item) => renderItemRow(item, s.rfp_available)).join("");
      })
      .join("");
    bindSignoffSelects();
    return;
  }

  tbody.innerHTML = filtered.map((item) => renderItemRow(item, s.rfp_available)).join("");
  bindSignoffSelects();
}

function openComplianceEditModal(reqId) {
  const modal = document.getElementById("compliance-edit-modal");
  if (!modal || !complianceState.data) return;
  const item = (complianceState.data.items || []).find((i) => i.req_id === reqId);
  if (!item) return;

  document.getElementById("ce-title").textContent = `Sửa ${item.req_id} (SQLite)`;
  document.getElementById("ce-req-id").value = item.req_id;
  document.getElementById("ce-status").value = item.status || "pending";
  document.getElementById("ce-owner").value = item.owner_role || "";
  document.getElementById("ce-route").value = item.workspace_route || "/employee/intake";
  document.getElementById("ce-section").value = item.workspace_section || "";
  document.getElementById("ce-summary").value = item.summary || "";
  document.getElementById("ce-files").value = (item.evidence_files || []).join("\n");
  document.getElementById("ce-note").value = item.note || "";
  modal.classList.remove("hidden");
}

function closeComplianceEditModal() {
  const modal = document.getElementById("compliance-edit-modal");
  if (modal) modal.classList.add("hidden");
}

function bindSignoffSelects() {
  document.querySelectorAll("[data-signoff-req]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const reqId = sel.dataset.signoffReq;
      const nextStatus = sel.value;
      const labelMap = {
        done: "ĐÃ XONG",
        checked: "ĐÃ CHECK",
        partial: "MỘT PHẦN",
        pending: "CHƯA LÀM",
        out_of_scope: "NGOÀI PHẠM VI",
      };
      sel.disabled = true;
      try {
        complianceState.data = await api("/api/compliance/status", {
          method: "POST",
          body: JSON.stringify({ req_id: reqId, status: nextStatus }),
        });
        renderCompliance();
        showToast(`Đã cập nhật ${reqId} → ${labelMap[nextStatus] || nextStatus} (SQLite)`);
      } catch (err) {
        showToast(err.message, true);
        renderCompliance();
      }
    });
  });

  document.querySelectorAll("[data-edit-req]").forEach((btn) => {
    btn.addEventListener("click", () => openComplianceEditModal(btn.dataset.editReq));
  });
}

document.getElementById("ce-close")?.addEventListener("click", closeComplianceEditModal);
document.getElementById("ce-cancel")?.addEventListener("click", closeComplianceEditModal);
document.getElementById("compliance-edit-modal")?.addEventListener("click", (e) => {
  if (e.target && e.target.id === "compliance-edit-modal") closeComplianceEditModal();
});

document.getElementById("compliance-edit-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const reqId = document.getElementById("ce-req-id").value;
  try {
    complianceState.data = await api("/api/compliance/item", {
      method: "POST",
      body: JSON.stringify({
        req_id: reqId,
        status: document.getElementById("ce-status").value,
        owner_role: document.getElementById("ce-owner").value,
        workspace_route: document.getElementById("ce-route").value,
        workspace_section: document.getElementById("ce-section").value,
        summary: document.getElementById("ce-summary").value,
        evidence_files: document.getElementById("ce-files").value,
        note: document.getElementById("ce-note").value,
      }),
    });
    closeComplianceEditModal();
    populateRouteFilter(complianceState.data);
    renderCompliance();
    showToast(`Đã lưu ${reqId} vào SQLite.`);
  } catch (err) {
    showToast(err.message, true);
  }
});

function populateRouteFilter(payload) {
  const select = document.getElementById("c-route-filter");
  if (!select) return;
  const routes = (payload.by_route || []).length
    ? payload.by_route
    : Array.from(new Set((payload.items || []).map((i) => i.workspace_route).filter(Boolean)))
        .map((r) => ({ route: r, ...getRouteMeta(r), total: (payload.items || []).filter((i) => i.workspace_route === r).length }))
        .sort((a, b) => a.order - b.order);

  select.innerHTML = ['<option value="all">Tất cả vị trí (01_–07_)</option>']
    .concat(
      routes.map(
        (r) => `<option value="${escapeHtml(r.route)}">${escapeHtml(r.code)} — ${escapeHtml(r.title)} (${r.total})</option>`
      )
    )
    .join("");
  select.value = complianceState.route;
}

async function loadCompliance() {
  try {
    complianceState.data = await api("/api/compliance");
    populateRouteFilter(complianceState.data);
    renderCompliance();
  } catch (err) {
    showToast(err.message, true);
  }
}

document.querySelectorAll("[data-cstatus]").forEach((btn) => {
  btn.addEventListener("click", () => setStatusFilter(btn.dataset.cstatus));
});

document.querySelectorAll("[data-kpi-status]").forEach((card) => {
  const apply = () => setStatusFilter(card.dataset.kpiStatus);
  card.addEventListener("click", apply);
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      apply();
    }
  });
});

document.getElementById("c-group-filter").addEventListener("change", (e) => {
  complianceState.group = e.target.value;
  renderCompliance();
});

document.getElementById("c-route-filter").addEventListener("change", (e) => {
  setRouteFilter(e.target.value);
});

document.getElementById("btn-reset-route-filter").addEventListener("click", () => {
  setRouteFilter("all");
});

document.getElementById("c-view-mode").addEventListener("change", (e) => {
  complianceState.viewMode = e.target.value;
  renderCompliance();
});

document.getElementById("c-search").addEventListener("input", (e) => {
  complianceState.search = e.target.value;
  renderCompliance();
});

let evalHoldoutResult = null;
let lastEvalData = null;

function renderHoldoutBox() {
  const res = evalHoldoutResult;
  if (!res) {
    return `
      <div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border);">
        <button id="btn-run-holdout" type="button" class="btn btn-secondary btn-sm">
          Chạy Holdout 600 mẫu (AT 01 / AT 02)
        </button>
      </div>
    `;
  }
  const at01 = res.at01 || {};
  const at02 = res.at02 || {};
  const ci = at01.ci_95 || {};
  return `
    <div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
        <strong class="mono" style="font-size:11px; color:var(--cyan);">HOLDOUT BENCHMARK (${res.records_evaluated} mẫu)</strong>
        <button id="btn-run-holdout" type="button" class="btn btn-secondary btn-sm">Chạy lại</button>
      </div>
      <div class="eval-row">
        <span>AT 01 Macro F1 (&ge;0.85)</span>
        <span class="mono"><strong>${Number(at01.macro_f1 || 0).toFixed(4)}</strong> <span class="badge ${at01.passed ? "badge-status-approved" : "badge-status-rejected"}">${at01.passed ? "PASS" : "FAIL"}</span></span>
      </div>
      <div class="eval-row">
        <span>AT 01 Min Theme F1 (&ge;0.75)</span>
        <span class="mono">${Number(at01.min_theme_f1 || 0).toFixed(4)} | CI [${Number(ci.low || 0).toFixed(3)}, ${Number(ci.high || 0).toFixed(3)}]</span>
      </div>
      <div class="eval-row" style="margin-top:4px;">
        <span>AT 02 E2E Aspect F1 (&ge;0.80)</span>
        <span class="mono"><strong>${Number(at02.end_to_end_macro_f1 || 0).toFixed(4)}</strong> <span class="badge ${at02.passed ? "badge-status-approved" : "badge-status-rejected"}">${at02.passed ? "PASS" : "FAIL"}</span></span>
      </div>
      <div class="eval-row">
        <span>AT 02 Matched / Extract F1</span>
        <span class="mono">${Number(at02.matched_aspect_sentiment_macro_f1 || 0).toFixed(4)} / ${Number((at02.aspect_extraction || {}).f1 || 0).toFixed(4)}</span>
      </div>
      <p class="subtitle" style="margin-top:6px; font-size:11px;">${escapeHtml(res.real_data_disclaimer || "")}</p>
    </div>
  `;
}

function renderEvalPanel(evalData) {
  const box = document.getElementById("eval-summary-box");
  if (!box || !evalData) return;
  lastEvalData = evalData;

  const macroPct = Math.round((evalData.macro_f1 || 0) * 100);
  const rowsHtml = (evalData.themes || [])
    .map(
      (t) => `
      <div class="eval-row">
        <span>${escapeHtml(getThemeLabel(t.theme_name))}</span>
        <span class="mono">F1: ${t.f1.toFixed(2)} | +${t.positive_count}/-${t.negative_count}</span>
      </div>
    `
    )
    .join("");

  box.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:12px;">
      <div class="eval-metrics">
        <div><span>Live Reviewed Macro F1:</span> <strong>${evalData.evaluated_items > 0 ? `${evalData.macro_f1.toFixed(3)} (${macroPct}%)` : "N/A"}</strong></div>
        <div><span>Chưa gán (abstention):</span> <strong>${evalData.abstention_count}</strong></div>
        <div><span>Chưa chốt (unresolved):</span> <strong>${evalData.unresolved_count}</strong></div>
        <div><span>Đã duyệt / tổng accepted:</span> <strong>${evalData.evaluated_items}/${evalData.total_accepted_items ?? evalData.evaluated_items}</strong></div>
      </div>
      <div class="eval-theme-list" style="margin-top:0;">${rowsHtml}</div>
    </div>
    ${renderHoldoutBox()}
  `;

  const runBtn = document.getElementById("btn-run-holdout");
  if (runBtn) {
    runBtn.addEventListener("click", async () => {
      runBtn.disabled = true;
      runBtn.textContent = "Đang chấm 600 mẫu...";
      try {
        evalHoldoutResult = await api("/api/evaluation/at01-at02");
        renderEvalPanel(lastEvalData);
        const ok = evalHoldoutResult.at01?.passed && evalHoldoutResult.at02?.passed;
        showToast(
          ok
            ? `Holdout 600 mẫu ĐẠT: AT 01 F1=${evalHoldoutResult.at01.macro_f1} | AT 02 E2E F1=${evalHoldoutResult.at02.end_to_end_macro_f1}`
            : "Holdout 600 mẫu chưa đạt ngưỡng AT 01 / AT 02.",
          !ok
        );
      } catch (err) {
        showToast(err.message, true);
        renderEvalPanel(lastEvalData);
      }
    });
  }
}

async function loadEvaluationPanel() {
  try {
    const evalData = await api("/api/evaluation");
    renderEvalPanel(evalData);
  } catch (err) {
    const box = document.getElementById("eval-summary-box");
    if (box) box.innerHTML = `<div class="subtitle">${escapeHtml(err.message)}</div>`;
  }
}

mountTopbar("compliance", () => {
  loadCompliance();
  loadEvaluationPanel();
});
loadCompliance();
loadEvaluationPanel();
