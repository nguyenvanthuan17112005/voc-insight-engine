// Nâng cấp bởi: Minh_Trung
const lexiconState = {
  priority_rules: [],
  theme_keywords: {},
  negative_hints: [],
  positive_hints: [],
  taxonomy: [],
  label_review_backlog: [],
  taxonomy_limits: { max_themes: 12, min_mandatory_g1: 3 },
};

function canEditLexicon() {
  return ["reviewer", "admin"].includes(getActiveRole());
}

function renderTagEditor(words, onRemove, onAdd, placeholder) {
  const editable = canEditLexicon();
  const tagsHtml = words.length
    ? words
        .map(
          (w, idx) => `
          <span class="lex-tag">
            <span>${escapeHtml(w)}</span>
            ${editable ? `<button type="button" class="lex-tag-del" data-idx="${idx}" title="${escapeHtml(tText("lexicon.del_kw_title"))}">&times;</button>` : ""}
          </span>
        `
        )
        .join("")
    : `<span class="subtitle">${tHtml("lexicon.no_keywords", null, true)}</span>`;

  const wrap = document.createElement("div");
  wrap.className = "lex-editor";
  wrap.innerHTML = `
    <div class="lex-tags">${tagsHtml}</div>
    ${
      editable
        ? `<div class="review-bar" style="margin-top: 8px;">
             <input type="text" class="review-note-input lex-add-input" placeholder="${escapeHtml(placeholder)}">
             <button type="button" class="btn btn-secondary btn-sm lex-add-btn">${escapeHtml(tText("common.add"))}</button>
           </div>`
        : ""
    }
  `;

  wrap.querySelectorAll(".lex-tag-del").forEach((btn) => {
    btn.addEventListener("click", () => onRemove(Number(btn.dataset.idx)));
  });

  if (editable) {
    const input = wrap.querySelector(".lex-add-input");
    const addBtn = wrap.querySelector(".lex-add-btn");
    const submitWord = () => {
      const val = input.value.trim();
      if (!val) return;
      onAdd(val);
      input.value = "";
    };
    addBtn.addEventListener("click", submitWord);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitWord();
      }
    });
  }
  return wrap;
}

function renderLexicon() {
  const editable = canEditLexicon();
  const saveBtn = document.getElementById("btn-save-lexicon");
  saveBtn.disabled = !editable;
  saveBtn.title = editable ? tText("lexicon.save_title_ok") : tText("lexicon.save_title_locked");

  document.getElementById("btn-add-priority").disabled = !editable;

  const themeContainer = document.getElementById("theme-lexicon-list");
  themeContainer.innerHTML = "";
  for (const themeKey of ALL_THEMES) {
    const words = lexiconState.theme_keywords[themeKey] || [];
    const card = document.createElement("article");
    card.className = "item-card";
    card.innerHTML = `
      <div class="item-meta">
        <strong>${escapeHtml(getThemeLabel(themeKey))}</strong>
        <span>${escapeHtml(tText("lexicon.kw_count", { n: words.length }))}</span>
      </div>
    `;
    const editor = renderTagEditor(
      words,
      (idx) => {
        words.splice(idx, 1);
        renderLexicon();
      },
      (word) => {
        if (!words.some((w) => w.toLowerCase() === word.toLowerCase())) {
          words.push(word);
        }
        renderLexicon();
      },
      tText("lexicon.add_kw_for", { name: getThemeLabel(themeKey) })
    );
    card.appendChild(editor);
    themeContainer.appendChild(card);
  }

  const pBody = document.getElementById("priority-table-body");
  if (!lexiconState.priority_rules.length) {
    pBody.innerHTML = `<tr><td colspan="4" class="empty-state">${tHtml("lexicon.p_empty_table")}</td></tr>`;
  } else {
    pBody.innerHTML = lexiconState.priority_rules
      .map(
        (r, idx) => `
        <tr>
          <td class="mono">${escapeHtml(r.rule_id)}</td>
          <td>${escapeHtml(r.group === "safety" ? tText("lexicon.p_group_safety") : tText("lexicon.p_group_interruption"))}</td>
          <td><strong>${escapeHtml(r.keyword)}</strong></td>
          <td>
            ${editable ? `<button type="button" class="btn btn-danger btn-sm" data-del-p="${idx}">${escapeHtml(tText("common.delete"))}</button>` : `<span class="subtitle">${escapeHtml(tText("common.read_only"))}</span>`}
          </td>
        </tr>
      `
      )
      .join("");

    pBody.querySelectorAll("[data-del-p]").forEach((btn) => {
      btn.addEventListener("click", () => {
        lexiconState.priority_rules.splice(Number(btn.dataset.delP), 1);
        renderLexicon();
      });
    });
  }

  const sentContainer = document.getElementById("sentiment-lexicon-list");
  sentContainer.innerHTML = "";

  const sentGroups = [
    { key: "negative_hints", title: tText("lexicon.neg_hints_title"), words: lexiconState.negative_hints },
    { key: "positive_hints", title: tText("lexicon.pos_hints_title"), words: lexiconState.positive_hints },
  ];

  for (const grp of sentGroups) {
    const card = document.createElement("article");
    card.className = "item-card";
    card.innerHTML = `
      <div class="item-meta">
        <strong>${escapeHtml(grp.title)}</strong>
        <span>${escapeHtml(tText("lexicon.kw_count", { n: grp.words.length }))}</span>
      </div>
    `;
    const editor = renderTagEditor(
      grp.words,
      (idx) => {
        grp.words.splice(idx, 1);
        renderLexicon();
      },
      (word) => {
        if (!grp.words.some((w) => w.toLowerCase() === word.toLowerCase())) {
          grp.words.push(word);
        }
        renderLexicon();
      },
      tText("lexicon.add_kw_for", { name: grp.title })
    );
    card.appendChild(editor);
    sentContainer.appendChild(card);
  }
  renderTaxonomyGovernance();
}

// [RFP: ANL 01 / Pilot Taxonomy / G1] Render bảng quản trị Taxonomy & AI Label Review Backlog
function renderTaxonomyGovernance() {
  const tbody = document.getElementById("taxonomy-table-body");
  const quotaBadge = document.getElementById("taxonomy-quota-badge");
  const saveTaxBtn = document.getElementById("btn-save-taxonomy");
  const addTaxBtn = document.getElementById("btn-add-taxonomy");
  const backlogList = document.getElementById("taxonomy-backlog-list");
  if (!tbody) return;

  const editable = canEditLexicon();
  const maxThemes = (lexiconState.taxonomy_limits && lexiconState.taxonomy_limits.max_themes) || 12;
  const minG1 = (lexiconState.taxonomy_limits && lexiconState.taxonomy_limits.min_mandatory_g1) || 3;
  const list = lexiconState.taxonomy || [];
  const mandatoryCount = list.filter((t) => t.mandatory).length;

  if (quotaBadge) {
    quotaBadge.textContent = `${list.length}/${maxThemes} chủ đề | G1 bắt buộc: ${mandatoryCount} (>=${minG1})`;
  }
  if (saveTaxBtn) saveTaxBtn.disabled = !editable;
  if (addTaxBtn) addTaxBtn.disabled = !editable || list.length >= maxThemes;

  tbody.innerHTML = list
    .map((t, idx) => {
      const lockMandatory = !editable || (t.mandatory && mandatoryCount <= minG1);
      const lockDelete = !editable || (t.mandatory && mandatoryCount <= minG1);
      return `
        <tr>
          <td class="mono" style="white-space:nowrap;"><strong>${escapeHtml(t.theme_id || `T${String(idx + 1).padStart(2, "0")}`)}</strong><br><span class="subtitle">${escapeHtml(t.version || "v0.1")}</span></td>
          <td class="mono">${escapeHtml(t.theme_name)}</td>
          <td>
            <label class="check-pill" style="margin:0;">
              <input type="checkbox" data-tax-mandatory="${idx}" ${t.mandatory ? "checked" : ""} ${lockMandatory ? "disabled" : ""}>
              <span>${t.mandatory ? "Bắt buộc G1" : "Tùy chọn"}</span>
            </label>
          </td>
          <td>
            <select data-tax-mode="${idx}" ${!editable ? "disabled" : ""} style="font-size:11px; padding:3px 6px;">
              <option value="auto" ${(t.mode || "auto") === "auto" ? "selected" : ""}>auto</option>
              <option value="manual_only" ${t.mode === "manual_only" ? "selected" : ""}>manual_only</option>
            </select>
          </td>
          <td style="font-size:12px;">
            <div><strong>Mô tả:</strong> ${escapeHtml(t.description || "—")}</div>
            ${t.inclusions ? `<div class="subtitle"><strong>Bao gồm:</strong> ${escapeHtml(t.inclusions)}</div>` : ""}
            ${t.exclusions ? `<div class="subtitle"><strong>Loại trừ:</strong> ${escapeHtml(t.exclusions)}</div>` : ""}
            ${t.example ? `<div class="subtitle"><strong>Ví dụ:</strong> ${escapeHtml(t.example)}</div>` : ""}
          </td>
          <td>
            <button type="button" class="btn btn-danger btn-sm" data-tax-del="${idx}" ${lockDelete ? "disabled" : ""}>Xóa</button>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("[data-tax-mandatory]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const idx = Number(cb.dataset.taxMandatory);
      lexiconState.taxonomy[idx].mandatory = cb.checked;
      renderTaxonomyGovernance();
    });
  });

  tbody.querySelectorAll("[data-tax-mode]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const idx = Number(sel.dataset.taxMode);
      lexiconState.taxonomy[idx].mode = sel.value;
    });
  });

  tbody.querySelectorAll("[data-tax-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.taxDel);
      lexiconState.taxonomy.splice(idx, 1);
      renderTaxonomyGovernance();
    });
  });

  if (backlogList) {
    const pending = (lexiconState.label_review_backlog || []).filter((b) => b.status === "pending");
    if (!pending.length) {
      backlogList.innerHTML = '<span class="subtitle">Chưa có nhãn lạ nào từ mô hình AI đang chờ duyệt.</span>';
    } else {
      backlogList.innerHTML = pending
        .map(
          (b) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 8px; border:1px solid var(--border); margin-bottom:6px;">
            <div>
              <span class="badge badge-quarantine mono">${escapeHtml(b.label)}</span>
              <span class="subtitle mono" style="margin-left:6px;">(${b.occurrences || 1} lần · ${escapeHtml(b.source || "ai_model")})</span>
              ${b.sample_text ? `<div class="subtitle" style="margin-top:3px;">"${escapeHtml(b.sample_text)}"</div>` : ""}
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-ok btn-sm" data-backlog-dec="approved" data-backlog-label="${escapeHtml(b.label)}" ${!editable ? "disabled" : ""}>Duyệt</button>
              <button type="button" class="btn btn-danger btn-sm" data-backlog-dec="rejected" data-backlog-label="${escapeHtml(b.label)}" ${!editable ? "disabled" : ""}>Từ chối</button>
            </div>
          </div>
        `
        )
        .join("");

      backlogList.querySelectorAll("[data-backlog-dec]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const res = await api("/api/taxonomy/backlog", {
              method: "POST",
              body: JSON.stringify({
                label: btn.dataset.backlogLabel,
                decision: btn.dataset.backlogDec,
              }),
            });
            lexiconState.label_review_backlog = res.label_review_backlog || [];
            renderTaxonomyGovernance();
            showToast(`Đã cập nhật backlog nhãn "${btn.dataset.backlogLabel}" → ${btn.dataset.backlogDec}`);
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    }
  }
}

async function loadLexicon() {
  try {
    const data = await api("/api/lexicon");
    lexiconState.priority_rules = data.priority_rules || [];
    lexiconState.theme_keywords = data.theme_keywords || {};
    lexiconState.negative_hints = data.negative_hints || [];
    lexiconState.positive_hints = data.positive_hints || [];
    lexiconState.taxonomy = data.taxonomy || [];
    lexiconState.label_review_backlog = data.label_review_backlog || [];
    lexiconState.taxonomy_limits = data.taxonomy_limits || { max_themes: 12, min_mandatory_g1: 3 };
    renderLexicon();
  } catch (err) {
    showToast(err.message, true);
  }
}

document.getElementById("btn-add-taxonomy")?.addEventListener("click", () => {
  const maxThemes = (lexiconState.taxonomy_limits && lexiconState.taxonomy_limits.max_themes) || 12;
  if (lexiconState.taxonomy.length >= maxThemes) {
    showToast(`Đã đạt trần tối đa ${maxThemes} chủ đề theo RFP.`, true);
    return;
  }
  const rawName = (document.getElementById("tax-new-name")?.value || "").trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_");
  const desc = (document.getElementById("tax-new-desc")?.value || "").trim();
  const mode = document.getElementById("tax-new-mode")?.value || "auto";
  const incl = (document.getElementById("tax-new-incl")?.value || "").trim();
  const excl = (document.getElementById("tax-new-excl")?.value || "").trim();
  if (!rawName || !desc) {
    showToast("Cần nhập đủ theme_name và mô tả chủ đề (RFP ANL 01).", true);
    return;
  }
  if (lexiconState.taxonomy.some((t) => t.theme_name === rawName)) {
    showToast(`Chủ đề "${rawName}" đã tồn tại.`, true);
    return;
  }
  const nextId = `T${String(lexiconState.taxonomy.length + 1).padStart(2, "0")}`;
  lexiconState.taxonomy.push({
    theme_id: nextId,
    theme_name: rawName,
    mandatory: false,
    mode,
    version: "v0.1",
    description: desc,
    inclusions: incl,
    exclusions: excl,
    example: "",
  });
  document.getElementById("tax-new-name").value = "";
  document.getElementById("tax-new-desc").value = "";
  document.getElementById("tax-new-incl").value = "";
  document.getElementById("tax-new-excl").value = "";
  renderTaxonomyGovernance();
});

document.getElementById("btn-save-taxonomy")?.addEventListener("click", async () => {
  try {
    await api("/api/taxonomy", {
      method: "POST",
      body: JSON.stringify({ taxonomy: lexiconState.taxonomy }),
    });
    showToast("Đã lưu Taxonomy (RFP: ANL 01 / Pilot Taxonomy).");
    await loadLexicon();
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("btn-add-priority").addEventListener("click", () => {
  const kw = document.getElementById("p-kw").value.trim();
  if (!kw) {
    showToast(tText("lexicon.p_empty_toast"), true);
    return;
  }
  const nextNum = lexiconState.priority_rules.length + 1;
  const rid = document.getElementById("p-id").value.trim() || `P${String(nextNum).padStart(2, "0")}`;
  const grp = document.getElementById("p-group").value;
  lexiconState.priority_rules.push({ rule_id: rid, group: grp, keyword: kw });
  document.getElementById("p-id").value = "";
  document.getElementById("p-kw").value = "";
  renderLexicon();
});

document.getElementById("btn-save-lexicon").addEventListener("click", async () => {
  try {
    await api("/api/lexicon", {
      method: "POST",
      body: JSON.stringify(lexiconState),
    });
    showToast(tText("lexicon.toast_lex_saved"));
    await loadLexicon();
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("btn-test-lexicon").addEventListener("click", async () => {
  const text = document.getElementById("lex-test-input").value.trim();
  if (!text) {
    showToast(tText("lexicon.test_empty_toast"), true);
    return;
  }
  try {
    const res = await api("/api/lexicon/test", {
      method: "POST",
      body: JSON.stringify({ text }),
    });
    const box = document.getElementById("lex-test-result");
    const flagsHtml = (res.priority_flags || [])
      .map((f) => `<span class="badge badge-priority">${escapeHtml(f.rule_id)}: ${escapeHtml(f.keyword)}</span>`)
      .join("");
    const themesHtml = (res.themes || [])
      .map((t) => `<span class="badge badge-theme">${escapeHtml(getThemeLabel(t))}</span>`)
      .join("");

    const aiBadge = res.ai_used
      ? '<span class="badge badge-status-approved">AI: Colab Pro</span>'
      : res.ai_error
        ? `<span class="badge badge-quarantine">${escapeHtml(tText("lexicon.test_mode_fallback", { err: res.ai_error }))}</span>`
        : `<span class="badge">${escapeHtml(tText("lexicon.test_mode_rules"))}</span>`;

    box.innerHTML = `
      <div class="item-text">${highlightText(text, res.evidence)}</div>
      <div class="badge-row">
        ${flagsHtml}
        ${themesHtml || `<span class="badge">${escapeHtml(tText("lexicon.test_no_theme"))}</span>`}
        <span class="badge">${escapeHtml(tText("lexicon.test_sentiment", { val: getSentimentLabel(res.sentiment_hint) }))}</span>
        ${aiBadge}
      </div>
    `;
    box.classList.remove("hidden");
  } catch (err) {
    showToast(err.message, true);
  }
});

async function loadAiConfig() {
  try {
    const cfg = await api("/api/ai/config");
    document.getElementById("ai-url").value = cfg.colab_url || "";
    document.getElementById("ai-enabled").checked = Boolean(cfg.enabled);
    const tokenInput = document.getElementById("ai-token");
    tokenInput.value = "";
    tokenInput.placeholder = cfg.has_token
      ? tText("lexicon.ai_token_saved", { masked: cfg.masked_token })
      : tText("lexicon.ai_token_enter");

    const badge = document.getElementById("ai-status-badge");
    if (cfg.enabled && cfg.colab_url) {
      badge.className = "badge badge-status-approved";
      badge.textContent = tText("lexicon.ai_badge_on");
    } else {
      badge.className = "badge";
      badge.textContent = tText("lexicon.ai_badge_off");
    }

    const editable = canEditLexicon();
    document.getElementById("btn-save-ai").disabled = !editable;
  } catch (err) {
    showToast(err.message, true);
  }
}

document.getElementById("btn-save-ai").addEventListener("click", async () => {
  try {
    const payload = {
      enabled: document.getElementById("ai-enabled").checked,
      colab_url: document.getElementById("ai-url").value.trim(),
    };
    const tokenVal = document.getElementById("ai-token").value.trim();
    if (tokenVal) payload.api_token = tokenVal;

    await api("/api/ai/config", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showToast(tText("lexicon.ai_toast_saved"));
    await loadAiConfig();
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("btn-check-ai").addEventListener("click", async () => {
  const badge = document.getElementById("ai-status-badge");
  badge.textContent = tText("lexicon.ai_checking");
  try {
    const res = await api("/api/ai/health", { method: "POST", body: "{}" });
    badge.className = "badge badge-status-approved";
    badge.textContent = `ONLINE (${res.remote?.model || "Colab Pro"})`;
    showToast(tText("lexicon.ai_toast_ok"));
  } catch (err) {
    badge.className = "badge badge-quarantine";
    badge.textContent = tText("lexicon.ai_badge_offline");
    showToast(err.message, true);
  }
});

async function refreshSimBankBadge() {
  const badge = document.getElementById("sim-bank-badge");
  if (!badge) return;
  try {
    const res = await api("/api/sim/presets", { suppressAuthModal: true });
    const tb = res.text_bank || {};
    badge.textContent = tb.exists
      ? `Bank: ${tb.total_templates || 0} câu (${tb.source_model || "Colab"})`
      : "Bank: 0 câu (mặc định)";
  } catch {
    badge.textContent = "Bank: --";
  }
}

document.getElementById("btn-gen-sim-bank")?.addEventListener("click", async () => {
  const btn = document.getElementById("btn-gen-sim-bank");
  const count = Number(document.getElementById("sim-gen-count")?.value || 6);
  btn.disabled = true;
  btn.textContent = "Đang gọi Colab /generate...";
  try {
    const res = await api("/api/sim/generate-bank", {
      method: "POST",
      body: JSON.stringify({ count_per_bucket: count }),
    });
    const tb = res.text_bank || {};
    showToast(`Đã lưu kho câu mô phỏng từ Colab Pro (${tb.total_templates || 0} câu) cho 00_SIM_ENV.`);
    await refreshSimBankBadge();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Sinh kho câu mô phỏng (/generate)";
  }
});

mountTopbar("lexicon", () => {
  renderLexicon();
  loadAiConfig();
  refreshSimBankBadge();
});
loadLexicon();
loadAiConfig();
refreshSimBankBadge();
