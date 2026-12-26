let activePresetId = "standard_pilot";
let presetsCache = [];
let chosenInlineBank = null;
let chosenInlineBankNames = [];

function getSimConfigFromForm() {
  return {
    preset: activePresetId,
    seed: Number(document.getElementById("sim-seed").value || 20261221),
    num_customers: Number(document.getElementById("sim-customers").value || 18),
    num_service_cases: Number(document.getElementById("sim-svc").value || 0),
    num_correspondence: Number(document.getElementById("sim-cor").value || 0),
    num_surveys: Number(document.getElementById("sim-srv").value || 0),
    days_span: Number(document.getElementById("sim-days").value || 60),
    date_start: document.getElementById("sim-date-start").value || "2026-10-01",
    survey_scale_mode: document.getElementById("sim-scale-mode").value || "mixed",
    include_safety_triggers: document.getElementById("sim-safety").checked,
    include_pii: document.getElementById("sim-pii").checked,
    include_prompt_injection: document.getElementById("sim-injection").checked,
    include_spam: document.getElementById("sim-spam").checked,
    include_quarantine: document.getElementById("sim-quarantine").checked,
    include_quoted_history: document.getElementById("sim-quoted").checked,
    include_mixed_sentiment: document.getElementById("sim-mixed").checked,
    use_ai: document.getElementById("sim-use-ai").checked,
    reset_before: document.getElementById("sim-reset-before").checked,
    inline_bank: chosenInlineBank,
  };
}

function applyPresetToForm(preset) {
  if (!preset || !preset.config) return;
  activePresetId = preset.id;
  const c = preset.config;
  document.getElementById("sim-seed").value = c.seed;
  document.getElementById("sim-customers").value = c.num_customers;
  document.getElementById("sim-svc").value = c.num_service_cases;
  document.getElementById("sim-cor").value = c.num_correspondence;
  document.getElementById("sim-srv").value = c.num_surveys;
  document.getElementById("sim-days").value = c.days_span;
  document.getElementById("sim-date-start").value = c.date_start;
  document.getElementById("sim-scale-mode").value = c.survey_scale_mode;
  document.getElementById("sim-safety").checked = Boolean(c.include_safety_triggers);
  document.getElementById("sim-pii").checked = Boolean(c.include_pii);
  document.getElementById("sim-injection").checked = Boolean(c.include_prompt_injection);
  document.getElementById("sim-spam").checked = Boolean(c.include_spam);
  document.getElementById("sim-quarantine").checked = Boolean(c.include_quarantine);
  document.getElementById("sim-quoted").checked = Boolean(c.include_quoted_history);
  document.getElementById("sim-mixed").checked = Boolean(c.include_mixed_sentiment);
  renderPresetButtons();
  updateDownloadLinks();
}

function updateDownloadLinks() {
  const seed = Number(document.getElementById("sim-seed").value || 20261221);
  const preset = encodeURIComponent(activePresetId);
  document.getElementById("dl-svc").href = `/api/sim/download?schema=service_case_feedback&preset=${preset}&seed=${seed}`;
  document.getElementById("dl-cor").href = `/api/sim/download?schema=curated_correspondence&preset=${preset}&seed=${seed}`;
  document.getElementById("dl-srv").href = `/api/sim/download?schema=survey_response&preset=${preset}&seed=${seed}`;
}

function renderPresetButtons() {
  const wrap = document.getElementById("sim-presets");
  if (!wrap) return;
  wrap.innerHTML = presetsCache
    .map((p) => {
      const active = p.id === activePresetId;
      return `
        <button type="button" class="btn ${active ? "btn-primary" : "btn-secondary"} btn-sm" style="text-align:left; display:flex; flex-direction:column; gap:2px; padding:8px 10px;" data-preset="${escapeHtml(p.id)}">
          <span class="mono" style="font-size:12px;">${escapeHtml(p.name)}</span>
          <span style="font-size:11px; opacity:0.85; font-weight:400;">${escapeHtml(p.description)}</span>
        </button>
      `;
    })
    .join("");
  wrap.querySelectorAll("button[data-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const p = presetsCache.find((x) => x.id === btn.dataset.preset);
      if (p) {
        applyPresetToForm(p);
        await runPreview();
      }
    });
  });
}

function renderStats(stats) {
  document.getElementById("sim-kpi-total").textContent = String(stats.total_rows || 0);
  const bs = stats.by_schema || {};
  document.getElementById("sim-kpi-schemas").textContent = `SVC: ${bs.service_case_feedback || 0} | COR: ${bs.curated_correspondence || 0} | SRV: ${bs.survey_response || 0}`;
  document.getElementById("sim-kpi-customers").textContent = String(stats.distinct_customers_configured || 0);
  const sec04El = document.getElementById("sim-kpi-sec04");
  if ((stats.distinct_customers_configured || 0) < 5) {
    sec04El.textContent = "SẼ BỊ ẨN (< 5 KH)";
    sec04El.style.color = "var(--yellow)";
  } else {
    sec04El.textContent = "Đủ ngưỡng (>= 5 KH)";
    sec04El.style.color = "var(--green)";
  }
  document.getElementById("sim-kpi-safety").textContent = String(stats.safety_injected || 0);
  document.getElementById("sim-kpi-restricted").textContent = `Restricted: ${stats.restricted_injected || 0} | PII: ${stats.pii_injected || 0}`;
  const edgeTotal = (stats.quarantine_candidates || 0) + (stats.duplicate_retries_injected || 0) + (stats.prompt_injection_injected || 0);
  document.getElementById("sim-kpi-edge").textContent = String(edgeTotal);
  document.getElementById("sim-kpi-edge-sub").textContent = `Lỗi: ${stats.quarantine_candidates || 0} | Retry: ${stats.duplicate_retries_injected || 0} | Inj: ${stats.prompt_injection_injected || 0}`;
}

function renderPreviewTables(preview) {
  const wrap = document.getElementById("sim-preview-tables");
  const schemas = [
    ["service_case_feedback", "service_case_feedback"],
    ["curated_correspondence", "curated_correspondence"],
    ["survey_response", "survey_response"],
  ];
  wrap.innerHTML = schemas
    .map(([key, label]) => {
      const rows = (preview && preview[key]) || [];
      if (!rows.length) {
        return `<div><div class="mono" style="font-size:12px; color:var(--muted); margin-bottom:4px;">${escapeHtml(label)} (0 dòng)</div></div>`;
      }
      const bodyHtml = rows
        .map(
          (r) => `
          <tr>
            <td class="mono">${escapeHtml(r.record_id)}</td>
            <td class="mono">${escapeHtml(r.customer_key)}</td>
            <td class="mono">${escapeHtml(r.author_role)}</td>
            <td class="mono">${escapeHtml(r.access_label)}</td>
            <td class="mono">${escapeHtml(r.event_time || "(unknown)")}</td>
            <td style="max-width:360px; white-space:pre-wrap;">${escapeHtml(r.text || "(empty)")}</td>
          </tr>`
        )
        .join("");
      return `
        <div>
          <div class="mono" style="font-size:12px; color:var(--cyan); margin-bottom:6px;">${escapeHtml(label)}</div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>record_id</th>
                  <th>customer</th>
                  <th>role</th>
                  <th>access</th>
                  <th>event_time</th>
                  <th>text</th>
                </tr>
              </thead>
              <tbody>${bodyHtml}</tbody>
            </table>
          </div>
        </div>
      `;
    })
    .join("");
}

function parseJsonObjects(rawText) {
  const text = String(rawText || "").replace(/^\uFEFF/, "").trim();
  if (!text) return [];
  try {
    const single = JSON.parse(text);
    if (Array.isArray(single)) return single;
    return [single];
  } catch {
    // Support concatenated JSON objects: {...}{...}
    const objects = [];
    let depth = 0;
    let inString = false;
    let escaped = false;
    let start = -1;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === "{") {
        if (depth === 0) start = i;
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0 && start !== -1) {
          objects.push(JSON.parse(text.slice(start, i + 1)));
          start = -1;
        }
      }
    }
    if (!objects.length) {
      throw new Error("Không tìm thấy JSON object hợp lệ.");
    }
    return objects;
  }
}

function mergeInlineBanks(banks) {
  const listKeys = [
    "mixed_templates",
    "safety_templates",
    "spam_templates",
    "survey_positive",
    "survey_neutral",
    "survey_negative",
  ];
  const merged = { service_templates: {} };
  for (const k of listKeys) merged[k] = [];

  const appendUnique = (arr, items) => {
    if (!Array.isArray(items)) return;
    for (const raw of items) {
      const s = String(raw || "").trim();
      if (s && !arr.includes(s)) arr.push(s);
    }
  };

  for (const bank of banks) {
    if (!bank || typeof bank !== "object" || Array.isArray(bank)) continue;
    if (bank.service_templates && typeof bank.service_templates === "object") {
      for (const [k, v] of Object.entries(bank.service_templates)) {
        if (!merged.service_templates[k]) merged.service_templates[k] = [];
        appendUnique(merged.service_templates[k], v);
      }
    }
    for (const k of listKeys) {
      appendUnique(merged[k], bank[k]);
    }
  }
  return merged;
}

function renderBankBadge() {
  const el = document.getElementById("sim-bank-status");
  if (!el) return;
  if (chosenInlineBank && chosenInlineBankNames.length) {
    el.className = "badge badge-status-approved mono";
    el.textContent =
      chosenInlineBankNames.length === 1
        ? `File: ${chosenInlineBankNames[0]}`
        : `${chosenInlineBankNames.length} file JSON`;
    el.title = chosenInlineBankNames.join(", ");
  } else {
    el.className = "badge mono";
    el.textContent = "Nguồn: mặc định";
    el.title = "";
  }
}

async function refreshSimStatus() {
  try {
    const data = await api("/api/sim/presets");
    presetsCache = data.presets || [];
    document.getElementById("sim-kpi-db").textContent = String(data.current_simulated_raw_count || 0);
    renderBankBadge();
    renderPresetButtons();
    updateDownloadLinks();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function runPreview() {
  updateDownloadLinks();
  const cfg = getSimConfigFromForm();
  try {
    const res = await api("/api/sim/preview", {
      method: "POST",
      body: JSON.stringify(cfg),
    });
    renderStats(res.stats);
    renderBankBadge();
    renderPreviewTables(res.preview);
    document.getElementById("sim-preview-tag").textContent = `PRESET: ${res.config.preset} | SEED: ${res.config.seed}`;
    if (chosenInlineBank && (!res.stats || res.stats.used_inline_bank !== true)) {
      const msg = "Server đang chạy bản cũ chưa nhận multi-file inline_bank. Hãy khởi động lại python -m voc.web.app rồi thử lại.";
      const out = document.getElementById("sim-import-result");
      if (out) out.textContent = msg;
      showToast(msg, true);
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleBankFileSelected(e) {
  const fileInput = e.target;
  const out = document.getElementById("sim-import-result");
  const clearBtn = document.getElementById("btn-clear-file");
  const injectJsonBtn = document.getElementById("btn-inject-json-direct");
  const files = fileInput && fileInput.files ? Array.from(fileInput.files) : [];
  if (!files.length) {
    chosenInlineBank = null;
    chosenInlineBankNames = [];
    if (clearBtn) clearBtn.classList.add("hidden");
    if (injectJsonBtn) injectJsonBtn.disabled = true;
    if (out) out.textContent = "Đang dùng mẫu mặc định.";
    renderBankBadge();
    await runPreview();
    return;
  }
  try {
    const parsedBanks = [];
    const names = [];
    for (const file of files) {
      const text = await file.text();
      let parsedList;
      try {
        parsedList = parseJsonObjects(text);
      } catch {
        throw new Error(`File "${file.name}" không phải JSON hợp lệ.`);
      }
      for (const parsed of parsedList) {
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error(`File "${file.name}" chứa phần tử không phải JSON object hợp lệ.`);
        }
        parsedBanks.push(parsed);
      }
      names.push(file.name);
    }
    chosenInlineBank = mergeInlineBanks(parsedBanks);
    chosenInlineBankNames = names;
    if (clearBtn) clearBtn.classList.remove("hidden");
    if (injectJsonBtn) injectJsonBtn.disabled = false;
    const svcCount = Object.values(chosenInlineBank.service_templates).reduce((a, b) => a + b.length, 0);
    const otherCount = [
      "mixed_templates",
      "safety_templates",
      "spam_templates",
      "survey_positive",
      "survey_neutral",
      "survey_negative",
    ].reduce((a, k) => a + (chosenInlineBank[k] || []).length, 0);
    if (out) {
      out.textContent = `Đã chọn ${names.length} file (${svcCount + otherCount} câu, đã khử trùng): ${names.join(", ")}`;
    }
    showToast(`Đã chọn ${names.length} file JSON (${svcCount + otherCount} câu).`);
    renderBankBadge();
    await runPreview();
  } catch (err) {
    chosenInlineBank = null;
    chosenInlineBankNames = [];
    fileInput.value = "";
    if (clearBtn) clearBtn.classList.add("hidden");
    if (injectJsonBtn) injectJsonBtn.disabled = true;
    if (out) out.textContent = err.message;
    showToast(err.message, true);
    renderBankBadge();
  }
}

async function clearChosenFile() {
  const fileInput = document.getElementById("sim-bank-file");
  if (fileInput) fileInput.value = "";
  chosenInlineBank = null;
  chosenInlineBankNames = [];
  document.getElementById("btn-clear-file")?.classList.add("hidden");
  const injectJsonBtn = document.getElementById("btn-inject-json-direct");
  if (injectJsonBtn) injectJsonBtn.disabled = true;
  const out = document.getElementById("sim-import-result");
  if (out) out.textContent = "Đang dùng mẫu mặc định.";
  renderBankBadge();
  await runPreview();
}

async function runInject(extraOptions = {}) {
  const cfg = { ...getSimConfigFromForm(), ...extraOptions };
  const btn = document.getElementById("btn-inject");
  btn.disabled = true;
  btn.textContent = "Đang bơm dữ liệu...";
  try {
    const res = await api("/api/sim/inject", {
      method: "POST",
      body: JSON.stringify(cfg),
    });
    renderStats(res.stats);
    const panel = document.getElementById("sim-result-panel");
    panel.style.display = "block";
    const rowsHtml = (res.batches || [])
      .map((b) => {
        const m = b.manifest || {};
        return `
          <tr>
            <td class="mono">#${escapeHtml(String(b.batch_id || ""))}</td>
            <td class="mono">${escapeHtml(m.schema_name || "")}</td>
            <td class="mono">${escapeHtml(String(m.received || 0))}</td>
            <td class="mono" style="color:var(--green);">${escapeHtml(String(m.accepted || 0))}</td>
            <td class="mono" style="color:var(--yellow);">${escapeHtml(String(m.duplicate_retries || 0))}</td>
            <td class="mono" style="color:var(--red);">${escapeHtml(String(m.quarantined || 0))}</td>
          </tr>
        `;
      })
      .join("");
    document.getElementById("sim-inject-results").innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Batch</th>
            <th>Schema</th>
            <th>Received</th>
            <th>Accepted</th>
            <th>Duplicate Retries</th>
            <th>Quarantined</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    await refreshSimStatus();
    showToast(`Đã bơm ${res.stats.total_rows} dòng mô phỏng (seed=${res.config.seed}) qua pipeline 01_INTAKE.`);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Bơm dữ liệu vào 01_INTAKE";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  mountTopbar("simulation", async () => {
    await refreshSimStatus();
    await runPreview();
  });

  document.getElementById("btn-preview").addEventListener("click", runPreview);
  document.getElementById("btn-inject").addEventListener("click", () => runInject());
  document.getElementById("btn-sim-reset").addEventListener("click", async () => {
    const btn = document.getElementById("btn-sim-reset");
    btn.disabled = true;
    btn.textContent = "Đang xóa...";
    try {
      await api("/api/sim/reset", { method: "POST", body: "{}" });
      document.getElementById("sim-result-panel").style.display = "none";
      showToast("Đã xóa sạch toàn bộ dữ liệu mô phỏng trong DB.");
      await refreshSimStatus();
      await runPreview();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = "Xóa sạch DB";
    }
  });
  document.getElementById("btn-inject-json-direct").addEventListener("click", async () => {
    if (!chosenInlineBank) {
      showToast("Vui lòng chọn ít nhất 1 file JSON trước.", true);
      return;
    }
    const directBtn = document.getElementById("btn-inject-json-direct");
    directBtn.disabled = true;
    directBtn.textContent = "Đang bơm...";
    try {
      await runInject({ full_bank_mode: true });
    } finally {
      directBtn.disabled = !chosenInlineBank;
      directBtn.textContent = "Bơm 100% câu JSON vào 01_INTAKE";
    }
  });
  document.getElementById("sim-bank-file").addEventListener("change", handleBankFileSelected);
  document.getElementById("btn-clear-file").addEventListener("click", clearChosenFile);
  document.getElementById("sim-seed").addEventListener("change", updateDownloadLinks);

  setTimeout(async () => {
    if (getActiveUser()) {
      await refreshSimStatus();
      await runPreview();
    }
  }, 250);
});
