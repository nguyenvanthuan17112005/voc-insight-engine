// Nâng cấp bởi: Minh_Trung
const classifyState = {
  filterMode: "all",
  theme: null,
  search: "",
  holdoutResult: null,
};

function renderHoldoutBox() {
  const res = classifyState.holdoutResult;
  if (!res) {
    return `
      <div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border);">
        <button id="btn-run-holdout" type="button" class="btn btn-secondary btn-sm" style="width:100%;">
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
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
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
      <p class="subtitle" style="margin-top:6px; font-size:10.5px;">${escapeHtml(res.real_data_disclaimer || "")}</p>
    </div>
  `;
}

function renderEvalPanel(evalData) {
  const box = document.getElementById("eval-summary-box");
  if (!box || !evalData) return;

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
    <div class="eval-metrics">
      <div><span>Live Reviewed Macro F1:</span> <strong>${evalData.evaluated_items > 0 ? `${evalData.macro_f1.toFixed(3)} (${macroPct}%)` : escapeHtml(tText("classify.eval_na"))}</strong></div>
      <div><span>${tHtml("classify.eval_abstention", null, true)}</span> <strong>${evalData.abstention_count}</strong></div>
      <div><span>${tHtml("classify.eval_unresolved", null, true)}</span> <strong>${evalData.unresolved_count}</strong></div>
      <div><span>${tHtml("classify.eval_reviewed_ratio", null, true)}</span> <strong>${evalData.evaluated_items}/${evalData.total_accepted_items ?? evalData.evaluated_items}</strong></div>
    </div>
    <div class="eval-theme-list">${rowsHtml}</div>
    <p class="subtitle" style="margin-top:8px; font-size:11px;">
      ${tHtml("classify.eval_footnote")}
    </p>
    ${renderHoldoutBox()}
  `;

  const runBtn = document.getElementById("btn-run-holdout");
  if (runBtn) {
    runBtn.addEventListener("click", async () => {
      runBtn.disabled = true;
      runBtn.textContent = "Đang chấm 600 mẫu...";
      try {
        classifyState.holdoutResult = await api("/api/evaluation/at01-at02");
        renderEvalPanel(evalData);
        const ok = classifyState.holdoutResult.at01?.passed && classifyState.holdoutResult.at02?.passed;
        showToast(
          ok
            ? `Holdout 600 mẫu ĐẠT: AT 01 F1=${classifyState.holdoutResult.at01.macro_f1} | AT 02 E2E F1=${classifyState.holdoutResult.at02.end_to_end_macro_f1}`
            : "Holdout 600 mẫu chưa đạt ngưỡng AT 01 / AT 02.",
          !ok
        );
      } catch (err) {
        showToast(err.message, true);
        renderEvalPanel(evalData);
      }
    });
  }
}

async function refreshClassify() {
  try {
    const params = new URLSearchParams({ status: "accepted" });
    if (classifyState.filterMode === "priority") params.set("priority_only", "true");
    if (classifyState.filterMode === "abstention") params.set("abstention_only", "true");
    if (classifyState.filterMode === "unresolved") params.set("adjudication_status", "unresolved");
    if (classifyState.theme) params.set("theme", classifyState.theme);
    if (classifyState.search.trim()) params.set("search", classifyState.search.trim());

    const [summary, data, evalData] = await Promise.all([
      api("/api/summary?mode=internal"),
      api(`/api/items?${params.toString()}`),
      api("/api/evaluation"),
    ]);

    renderEvalPanel(evalData);

    document.getElementById("role-access-note").innerHTML = summary.can_view_restricted
      ? tHtml("classify.role_can_view", { role: escapeHtml(summary.role) })
      : tHtml("classify.role_hidden", { role: escapeHtml(summary.role) });

    const suppressedSet = new Set(
      (summary.themes || []).filter((t) => t.count === null).map((t) => t.theme_name)
    );
    if (classifyState.theme && suppressedSet.has(classifyState.theme)) {
      classifyState.theme = null;
      return refreshClassify();
    }

    const clearBtn = document.getElementById("btn-clear-theme");
    clearBtn.classList.toggle("hidden", !classifyState.theme);

    const themeBox = document.getElementById("theme-filter-list");
    themeBox.innerHTML = summary.themes
      .map((t) => {
        const hidden = t.count === null;
        const active = !hidden && classifyState.theme === t.theme_name ? "active" : "";
        const pct = hidden || t.share_pct === null ? 0 : t.share_pct;
        const countLabel = hidden ? "[SUPPRESSED]" : `${t.count} (${pct}%)`;
        const suppressedAttr = hidden
          ? 'data-suppressed="true" aria-disabled="true"'
          : "";
        return `
        <button class="theme-row ${active} ${hidden ? "suppressed" : ""}" data-theme="${escapeHtml(t.theme_name)}" ${suppressedAttr}>
          <div class="theme-row-top">
            <span>${escapeHtml(getThemeLabel(t.theme_name))}</span>
            <strong>${countLabel}</strong>
          </div>
          <div class="theme-bar-bg"><div class="theme-bar-fill" style="width:${Math.min(pct, 100)}%"></div></div>
        </button>
      `;
      })
      .join("");

    themeBox.querySelectorAll(".theme-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.suppressed === "true") {
          showToast(
            "Chủ đề này bị ẩn theo quy tắc bảo mật SEC 04 (< 5 khách hàng định danh hoặc ẩn bù trừ). Vai trò Analyst không được lọc xem chi tiết.",
            true
          );
          return;
        }
        classifyState.theme = classifyState.theme === btn.dataset.theme ? null : btn.dataset.theme;
        refreshClassify();
      });
    });

    const list = document.getElementById("classify-list");
    if (!data.items.length) {
      list.innerHTML = `<div class="empty-state">${tHtml("classify.empty_list")}</div>`;
      return;
    }

    list.innerHTML = data.items
      .map((item) => {
        const hasP = item.priority_flags.length > 0;
        const isAbstention = item.themes.length === 0;
        const isUnresolved = item.adjudication_status === "unresolved";

        const flagsHtml = item.priority_flags
          .map((f) => `<span class="badge badge-priority">${escapeHtml(f.rule_id)}: ${escapeHtml(f.keyword)}</span>`)
          .join("");

        const aspects = item.aspect_sentiments || {};
        const themeBadges = item.themes
          .map((t) => {
            const aspSent = aspects[t] || item.sentiment_hint;
            return `<span class="badge badge-theme">${escapeHtml(getThemeLabel(t))} · ${escapeHtml(getSentimentLabel(aspSent))}</span>`;
          })
          .join("");

        const statusBadges = [
          isAbstention ? `<span class="badge badge-quarantine">${escapeHtml(tText("classify.badge_abstention"))}</span>` : "",
          isUnresolved ? `<span class="badge badge-priority">${escapeHtml(tText("classify.badge_unresolved"))}</span>` : "",
        ].join("");

        const aspectRows = ALL_THEMES.map((t) => {
          const checked = item.themes.includes(t);
          const aspSent = aspects[t] || item.sentiment_hint || "neutral";
          return `
            <div class="aspect-edit-pill">
              <label class="check-pill">
                <input type="checkbox" data-theme-cb="${item.id}" value="${t}" ${checked ? "checked" : ""}>
                ${escapeHtml(getThemeLabel(t))}
              </label>
              <select class="aspect-sent-select ${checked ? "" : "hidden"}" data-aspect-sent="${item.id}:${t}" data-sent="${escapeHtml(aspSent)}">
                <option value="negative" ${aspSent === "negative" ? "selected" : ""}>${escapeHtml(getSentimentLabel("negative"))}</option>
                <option value="positive" ${aspSent === "positive" ? "selected" : ""}>${escapeHtml(getSentimentLabel("positive"))}</option>
                <option value="mixed" ${aspSent === "mixed" ? "selected" : ""}>${escapeHtml(getSentimentLabel("mixed"))}</option>
                <option value="neutral" ${aspSent === "neutral" ? "selected" : ""}>${escapeHtml(getSentimentLabel("neutral"))}</option>
              </select>
            </div>
          `;
        }).join("");

        const evidenceListHtml = (item.evidence || []).length
          ? item.evidence
              .map((ev) => {
                const isAi = String(ev.label || "").startsWith("ai:");
                const srcLabel = isAi ? "Colab AI" : escapeHtml(tText("classify.src_rules"));
                const rawLbl = String(ev.label || "").replace(/^ai:/, "");
                const dispLbl = ALL_THEMES.includes(rawLbl) ? getThemeLabel(rawLbl) : rawLbl;
                return `<div class="evidence-row"><span class="mono">[${ev.start}..${ev.end}]</span> <strong>${escapeHtml(dispLbl)}</strong> (${srcLabel}): "${escapeHtml(ev.quote)}"</div>`;
              })
              .join("")
          : `<div class="subtitle">${tHtml("classify.no_evidence")}</div>`;

        const overrideInfo = item.override_at
          ? `<div class="override-meta">${escapeHtml(tText("classify.last_override", { role: item.override_by_role || "?", at: item.override_at }))}${item.override_reason ? escapeHtml(tText("classify.reason_prefix", { reason: item.override_reason })) : ""}</div>`
          : "";

        const scopeVal = item.access_label === "restricted" ? tText("common.restricted") : tText("common.internal");

        return `
        <article class="item-card ${hasP ? "has-priority" : ""}">
          <div class="item-meta">
            <strong>${escapeHtml(item.record_id)} (v${escapeHtml(item.record_version)})</strong>
            <span>${escapeHtml(tText("classify.meta_scope", { val: scopeVal }))}</span>
            <span>${escapeHtml(tText("classify.meta_customer", { val: item.customer_key || tText("common.unknown") }))}</span>
            <span>${escapeHtml(tText("classify.meta_case", { val: item.case_key || tText("common.unknown") }))}</span>
            <span>${escapeHtml(tText("classify.meta_sentiment", { val: getSentimentLabel(item.sentiment_hint) }))}</span>
          </div>
          <div class="item-text">${highlightText(item.text, item.evidence)}</div>
          <div class="badge-row">
            ${!(item.text || "").trim() ? `<span class="badge badge-status-pending">${tHtml("intake.empty_text", {}, true)}</span>` : ""}
            ${flagsHtml}
            ${themeBadges}
            ${statusBadges}
          </div>
          <details class="evidence-details">
            <summary>${escapeHtml(tText("classify.evidence_summary", { n: (item.evidence || []).length }))}</summary>
            <div class="evidence-list">${evidenceListHtml}</div>
          </details>
          ${overrideInfo}
          <div class="review-bar" style="flex-direction: column; align-items: stretch;">
            <div class="aspect-edit-grid">${aspectRows}</div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:6px;">
              <select data-sentiment-for="${item.id}" title="${escapeHtml(tText("classify.overall_sentiment_title"))}">
                <option value="negative" ${item.sentiment_hint === "negative" ? "selected" : ""}>${escapeHtml(tText("classify.overall_prefix", { val: getSentimentLabel("negative") }))}</option>
                <option value="positive" ${item.sentiment_hint === "positive" ? "selected" : ""}>${escapeHtml(tText("classify.overall_prefix", { val: getSentimentLabel("positive") }))}</option>
                <option value="mixed" ${item.sentiment_hint === "mixed" ? "selected" : ""}>${escapeHtml(tText("classify.overall_prefix", { val: getSentimentLabel("mixed") }))}</option>
                <option value="neutral" ${item.sentiment_hint === "neutral" ? "selected" : ""}>${escapeHtml(tText("classify.overall_prefix", { val: getSentimentLabel("neutral") }))}</option>
              </select>
              <label class="check-pill">
                <input type="checkbox" data-unresolved-for="${item.id}" ${isUnresolved ? "checked" : ""}>
                ${escapeHtml(tText("classify.badge_unresolved"))}
              </label>
              <input class="review-note-input" type="text" data-reason-for="${item.id}" value="${escapeHtml(item.override_reason || "")}" placeholder="${escapeHtml(tText("classify.reason_placeholder"))}">
              <button class="btn btn-ok btn-sm" data-save-themes="${item.id}">${escapeHtml(tText("classify.save_override_btn"))}</button>
            </div>
          </div>
        </article>
      `;
      })
      .join("");

    list.querySelectorAll("[data-theme-cb]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const sel = list.querySelector(`[data-aspect-sent="${cb.dataset.themeCb}:${cb.value}"]`);
        if (sel) sel.classList.toggle("hidden", !cb.checked);
      });
    });

    list.querySelectorAll("[data-aspect-sent]").forEach((sel) => {
      sel.addEventListener("change", () => {
        sel.dataset.sent = sel.value;
      });
    });

    list.querySelectorAll("[data-save-themes]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.saveThemes;
        const selected = [...list.querySelectorAll(`[data-theme-cb="${id}"]:checked`)].map((cb) => cb.value);
        const aspectSentiments = {};
        for (const t of selected) {
          const sel = list.querySelector(`[data-aspect-sent="${id}:${t}"]`);
          if (sel) aspectSentiments[t] = sel.value;
        }
        const sent = list.querySelector(`[data-sentiment-for="${id}"]`).value;
        const reason = list.querySelector(`[data-reason-for="${id}"]`).value;
        const unresolved = list.querySelector(`[data-unresolved-for="${id}"]`).checked;
        try {
          await api(`/api/items/${id}/themes`, {
            method: "POST",
            body: JSON.stringify({
              themes: selected,
              aspect_sentiments: aspectSentiments,
              sentiment_hint: sent,
              reason,
              adjudication_status: unresolved ? "unresolved" : "resolved",
            }),
          });
          showToast(tText("classify.toast_saved", { id }));
          await refreshClassify();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  } catch (err) {
    showToast(err.message, true);
  }
}

document.querySelectorAll("[data-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
    classifyState.filterMode = btn.dataset.filter;
    refreshClassify();
  });
});

document.getElementById("btn-clear-theme").addEventListener("click", () => {
  classifyState.theme = null;
  refreshClassify();
});

const debouncedRefreshClassify = debounce(refreshClassify, 250);
document.getElementById("search-input").addEventListener("input", (e) => {
  classifyState.search = e.target.value;
  debouncedRefreshClassify();
});

mountTopbar("classification", refreshClassify);
refreshClassify();
