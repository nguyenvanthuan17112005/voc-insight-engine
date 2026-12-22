let activePresetId = "standard_pilot";
let presetsCache = [];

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

function renderBankBadge(bank) {
  const el = document.getElementById("sim-bank-status");
  if (!el) return;
  if (bank && bank.exists) {
    el.className = "badge badge-status-approved mono";
    el.textContent = `Colab Bank: ${bank.total_templates || 0} câu (${bank.source_model || "Colab"})`;
  } else {
    el.className = "badge mono";
    el.textContent = "Colab Bank: 0 câu (dùng mẫu mặc định)";
  }
}

async function refreshSimStatus() {
  try {
    const data = await api("/api/sim/presets");
    presetsCache = data.presets || [];
    document.getElementById("sim-kpi-db").textContent = String(data.current_simulated_raw_count || 0);
    renderBankBadge(data.text_bank);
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
    renderBankBadge(res.stats && res.stats.text_bank);
    renderPreviewTables(res.preview);
    document.getElementById("sim-preview-tag").textContent = `PRESET: ${res.config.preset} | SEED: ${res.config.seed}`;
  } catch (err) {
    showToast(err.message, true);
  }
}

async function runAiGenerate() {
  const btn = document.getElementById("btn-ai-generate");
  const out = document.getElementById("sim-ai-result");
  btn.disabled = true;
  btn.textContent = "AI đang viết...";
  out.textContent = "Có thể mất đến 2 phút.";
  try {
    const res = await api("/api/sim/generate-bank", {
      method: "POST",
      body: JSON.stringify({
        count_per_bucket: Number(document.getElementById("sim-ai-count").value || 3),
        style_notes: document.getElementById("sim-ai-notes").value.trim(),
      }),
    });
    const bank = res.text_bank || {};
    out.textContent = `Xong. Kho câu AI hiện có ${bank.total_templates || 0} câu (${bank.source_model || "Colab"}).`;
    await runPreview();
  } catch (err) {
    out.textContent = err.message;
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "AI sinh câu (generate)";
  }
}

async function runInject() {
  const cfg = getSimConfigFromForm();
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
  document.getElementById("btn-inject").addEventListener("click", runInject);
  document.getElementById("btn-ai-generate").addEventListener("click", runAiGenerate);
  document.getElementById("sim-seed").addEventListener("change", updateDownloadLinks);

  setTimeout(async () => {
    if (getActiveUser()) {
      await refreshSimStatus();
      await runPreview();
    }
  }, 250);
});
