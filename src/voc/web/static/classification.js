const classifyState = {
  filterMode: "all",
  theme: null,
  search: "",
  items: [],
  selectedId: null,
  draftThemes: [],
  draftAspects: {},
  draftSentiment: "neutral",
  draftUnresolved: false,
  draftReason: "",
  addThemeOpen: false,
  themeDdOpen: false,
  themeDdQuery: "",
  statusDdOpen: false,
  searchSuggestOpen: false,
  lastSummary: null,
  viewMode: (() => {
    try {
      return localStorage.getItem("voc_classify_view") || "chat";
    } catch {
      return "chat";
    }
  })(),
};

function resolveQuotedSide(headerLine) {
  const h = String(headerLine || "").trim();
  if (!h) return "unknown";
  if (/(^|[\s<@])(songnhat\s+support|support@songnhat|cskh@songnhat|nhân viên|bộ phận hỗ trợ)([\s>@.,:]|$)/i.test(h)) {
    return "staff";
  }
  return "unknown";
}

function splitQuotedLinesForDisplay(text) {
  const full = String(text || "");
  const lines = full.split(/\r?\n/);
  let firstQuotedIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trimStart().startsWith(">")) {
      firstQuotedIdx = i;
      break;
    }
  }
  if (firstQuotedIdx === -1) {
    return { mainText: full, quotedBlocks: [] };
  }
  const mainLines = lines.slice(0, firstQuotedIdx);
  const quotedLines = lines.slice(firstQuotedIdx).map((l) => l.replace(/^\s*>\s?/, ""));
  const headerLine = quotedLines[0] || "";
  const hasHeader = /^on\s.+\swrote:$/i.test(headerLine.trim());
  return {
    mainText: mainLines.join("\n").replace(/\s+$/, ""),
    quotedBlocks: [
      {
        side: hasHeader ? resolveQuotedSide(headerLine) : "unknown",
        header: hasHeader ? headerLine.trim() : "",
        text: (hasHeader ? quotedLines.slice(1) : quotedLines).join("\n").trim(),
      },
    ],
  };
}

function syncDraftFromItem(item) {
  if (!item) {
    classifyState.draftThemes = [];
    classifyState.draftAspects = {};
    classifyState.draftSentiment = "neutral";
    classifyState.draftUnresolved = false;
    classifyState.draftReason = "";
    return;
  }
  classifyState.draftThemes = [...(item.themes || [])];
  classifyState.draftAspects = { ...(item.aspect_sentiments || {}) };
  classifyState.draftSentiment = item.sentiment_hint || "neutral";
  classifyState.draftUnresolved = item.adjudication_status === "unresolved";
  classifyState.draftReason = item.override_reason || "";
}

function getSelectedItem() {
  return classifyState.items.find((x) => String(x.id) === String(classifyState.selectedId)) || null;
}

function formatRelativeTime(isoStr) {
  const raw = String(isoStr || "").trim();
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
  if (diffSec < 10) return "vừa xong";
  if (diffSec < 60) return `${diffSec} giây trước`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} tháng trước`;
  return `${Math.floor(diffMonth / 12)} năm trước`;
}

function sentimentToneClass(sent) {
  if (sent === "positive") return "tone-pos";
  if (sent === "negative") return "tone-neg";
  if (sent === "mixed") return "tone-mix";
  return "tone-neu";
}

const STATUS_FILTER_OPTIONS = [
  { key: "all", label: "Tất cả hợp lệ" },
  { key: "priority", label: "Chỉ cờ ưu tiên" },
  { key: "abstention", label: "Chưa gán chủ đề" },
  { key: "unresolved", label: "Chưa chốt (Trọng tài)" },
];

function renderEvalBar(evalData) {
  const bar = document.getElementById("classify-eval-bar");
  if (!bar || !evalData) return;
  const f1 = Number(evalData.macro_f1 || 0);
  const macroPct = Math.round(f1 * 100);
  const hasReviewed = evalData.evaluated_items > 0;
  const f1Text = hasReviewed ? `${f1.toFixed(3)} (${macroPct}%)` : escapeHtml(tText("classify.eval_na"));
  const badgeCls = !hasReviewed
    ? "f1-neu"
    : f1 >= 0.85
      ? "f1-pass"
      : f1 >= 0.6
        ? "f1-warn"
        : "f1-low";
  const tip = `Chưa gán ${evalData.abstention_count} / Chưa chốt ${evalData.unresolved_count} / Đã duyệt ${evalData.evaluated_items}/${evalData.total_accepted_items ?? evalData.evaluated_items}`;
  bar.innerHTML = `
    <span class="f1-badge ${badgeCls} mono" title="${escapeHtml(tip)}">Macro F1: <strong>${f1Text}</strong></span>
    <a href="/employee/compliance" class="eval-link mono">07_RFP_MAP &rarr;</a>
  `;
}

function updateSearchDecorators() {
  const inp = document.getElementById("search-input");
  const clearBtn = document.getElementById("btn-clear-search");
  const labelEl = document.getElementById("search-btn-label");
  const toggleBtn = document.getElementById("btn-search-toggle");
  const val = inp ? inp.value.trim() : "";
  if (clearBtn) clearBtn.classList.toggle("hidden", !(inp && inp.value.length > 0));
  if (labelEl) labelEl.textContent = val ? `Tìm: ${val.slice(0, 18)}${val.length > 18 ? "..." : ""}` : "Tìm kiếm";
  if (toggleBtn) {
    toggleBtn.classList.toggle("is-active", Boolean(val));
    toggleBtn.setAttribute("aria-expanded", classifyState.searchSuggestOpen ? "true" : "false");
  }
}

function renderSearchSuggestions() {
  const pop = document.getElementById("search-suggest-popover");
  const listEl = document.getElementById("search-suggest-list");
  const inp = document.getElementById("search-input");
  if (!pop || !listEl) return;

  updateSearchDecorators();
  if (!classifyState.searchSuggestOpen) {
    pop.classList.add("hidden");
    return;
  }
  pop.classList.remove("hidden");

  const isEmpty = !(inp && inp.value.trim());
  if (!isEmpty) {
    listEl.innerHTML = "";
    return;
  }

  const recentIds = classifyState.items.slice(0, 3).map((x) => x.record_id);
  const recentHtml = recentIds.length
    ? recentIds
        .map(
          (rid) =>
            `<button type="button" class="flat-popover-option" data-suggest-query="id:${escapeHtml(rid)}"><span class="mono">${escapeHtml(rid)}</span><span class="muted-text" style="font-size:11px;">mã gần đây</span></button>`
        )
        .join("")
    : "";

  listEl.innerHTML = `
    <div class="suggest-head">Lọc nhanh</div>
    <button type="button" class="flat-popover-option" data-suggest-status="priority">
      <span>cờ ưu tiên</span><span class="muted-text" style="font-size:11px;">trạng thái</span>
    </button>
    <button type="button" class="flat-popover-option" data-suggest-status="abstention">
      <span>chưa gán</span><span class="muted-text" style="font-size:11px;">trạng thái</span>
    </button>
    ${recentHtml}
    <div class="suggest-head" style="border-top:1px solid rgba(255,255,255,0.06);">Cú pháp gợi ý</div>
    <button type="button" class="flat-popover-option" data-suggest-prefix="id:">
      <span class="mono">id:</span><span class="muted-text" style="font-size:11px;">tìm theo mã bản ghi</span>
    </button>
    <button type="button" class="flat-popover-option" data-suggest-prefix="kh:">
      <span class="mono">kh:</span><span class="muted-text" style="font-size:11px;">tìm theo mã khách hàng</span>
    </button>
  `;

  listEl.querySelectorAll("[data-suggest-status]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      classifyState.filterMode = btn.dataset.suggestStatus;
      classifyState.searchSuggestOpen = false;
      renderSearchSuggestions();
      renderStatusDropdown();
      refreshClassify();
    });
  });
  listEl.querySelectorAll("[data-suggest-query]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const val = btn.dataset.suggestQuery;
      inp.value = val;
      classifyState.search = val;
      classifyState.searchSuggestOpen = false;
      renderSearchSuggestions();
      refreshClassify();
    });
  });
  listEl.querySelectorAll("[data-suggest-prefix]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      inp.value = btn.dataset.suggestPrefix;
      classifyState.search = inp.value;
      renderSearchSuggestions();
      inp.focus();
    });
  });
}

function renderStatusDropdown() {
  const btn = document.getElementById("btn-status-dd");
  const labelEl = document.getElementById("status-dd-label");
  const pop = document.getElementById("status-dd-popover");
  if (!btn || !labelEl || !pop) return;

  const activeOpt = STATUS_FILTER_OPTIONS.find((o) => o.key === classifyState.filterMode) || STATUS_FILTER_OPTIONS[0];
  labelEl.textContent = classifyState.filterMode === "all" ? "Trạng thái" : activeOpt.label;
  btn.classList.toggle("is-active", classifyState.filterMode !== "all");
  btn.setAttribute("aria-expanded", classifyState.statusDdOpen ? "true" : "false");

  if (!classifyState.statusDdOpen) {
    pop.classList.add("hidden");
    return;
  }

  pop.innerHTML = `<div class="flat-popover-list">${STATUS_FILTER_OPTIONS.map(
    (o) => `
      <button type="button" class="flat-popover-option ${o.key === classifyState.filterMode ? "active" : ""}" data-status-opt="${o.key}">
        <span>${escapeHtml(o.label)}</span>
        ${o.key === classifyState.filterMode ? '<span class="mono">&#10003;</span>' : ""}
      </button>`
  ).join("")}</div>`;
  pop.classList.remove("hidden");

  pop.querySelectorAll("[data-status-opt]").forEach((optBtn) => {
    optBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      classifyState.filterMode = optBtn.dataset.statusOpt;
      classifyState.statusDdOpen = false;
      renderStatusDropdown();
      refreshClassify();
    });
  });
}

function renderThemeChips(summary) {
  const btn = document.getElementById("btn-theme-dd");
  const labelEl = document.getElementById("theme-dd-label");
  const pop = document.getElementById("theme-dd-popover");
  if (!btn || !labelEl || !pop) return;

  const allThemes = summary ? summary.themes || [] : [];
  const unassigned = summary ? summary.unassigned_theme : null;

  if (!classifyState.theme) {
    labelEl.textContent = "Chủ đề";
    btn.classList.remove("is-active");
  } else if (classifyState.theme === "__unassigned__") {
    const cnt = unassigned && unassigned.count !== null ? ` (${unassigned.count})` : "";
    labelEl.textContent = `Chưa gán${cnt}`;
    btn.classList.add("is-active");
  } else {
    const found = allThemes.find((t) => t.theme_name === classifyState.theme);
    const cnt = found && found.count !== null ? ` (${found.count})` : "";
    labelEl.textContent = `${getThemeLabel(classifyState.theme)}${cnt}`;
    btn.classList.add("is-active");
  }

  btn.setAttribute("aria-expanded", classifyState.themeDdOpen ? "true" : "false");
  if (!classifyState.themeDdOpen) {
    pop.classList.add("hidden");
    return;
  }

  const q = (classifyState.themeDdQuery || "").trim().toLowerCase();
  const filtered = q
    ? allThemes.filter(
        (t) =>
          getThemeLabel(t.theme_name).toLowerCase().includes(q) ||
          t.theme_name.toLowerCase().includes(q)
      )
    : allThemes;

  const rows = filtered
    .map((t) => {
      const hidden = t.count === null;
      const active = !hidden && classifyState.theme === t.theme_name ? "active" : "";
      const countLabel = hidden ? "SEC 04" : String(t.count);
      return `
        <button type="button" class="flat-popover-option ${active} ${hidden ? "suppressed" : ""}" data-theme="${escapeHtml(t.theme_name)}" ${hidden ? 'data-suppressed="true" aria-disabled="true"' : ""}>
          <span>${escapeHtml(getThemeLabel(t.theme_name))}</span>
          <span class="mono chip-count">${countLabel}</span>
        </button>
      `;
    })
    .join("");

  const unassignedRow =
    unassigned && (!q || "chưa gán chủ đề".includes(q))
      ? `
        <button type="button" class="flat-popover-option ${classifyState.theme === "__unassigned__" ? "active" : ""} ${unassigned.count === null ? "suppressed" : ""}" data-theme="__unassigned__" ${unassigned.count === null ? 'data-suppressed="true" aria-disabled="true"' : ""}>
          <span class="tone-mix">Chưa gán chủ đề</span>
          <span class="mono chip-count">${unassigned.count === null ? "SEC 04" : unassigned.count}</span>
        </button>
      `
      : "";

  const clearRow = classifyState.theme
    ? `<div class="dd-footer-bar"><button type="button" id="btn-dd-clear-theme" class="btn-link">Bỏ lọc chủ đề</button></div>`
    : "";

  pop.innerHTML = `
    <input type="search" id="theme-dd-search" class="flat-popover-search" placeholder="Tìm nhanh chủ đề..." value="${escapeHtml(classifyState.themeDdQuery)}">
    <div class="flat-popover-list">
      ${rows}${unassignedRow}
      ${!rows && !unassignedRow ? `<div class="muted-text" style="padding:8px 10px; font-size:12px;">Không tìm thấy chủ đề.</div>` : ""}
    </div>
    ${clearRow}
  `;
  pop.classList.remove("hidden");

  pop.querySelectorAll("[data-theme]").forEach((optBtn) => {
    optBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (optBtn.dataset.suppressed === "true") {
        showToast(
          "Chủ đề này bị ẩn theo quy tắc bảo mật SEC 04 (< 5 khách hàng định danh hoặc ẩn bù trừ).",
          true
        );
        return;
      }
      const next = optBtn.dataset.theme || null;
      classifyState.theme = next === classifyState.theme ? null : next;
      classifyState.themeDdOpen = false;
      refreshClassify();
    });
  });

  document.getElementById("btn-dd-clear-theme")?.addEventListener("click", (e) => {
    e.stopPropagation();
    classifyState.theme = null;
    classifyState.themeDdOpen = false;
    refreshClassify();
  });

  document.getElementById("theme-dd-search")?.addEventListener("input", (e) => {
    classifyState.themeDdQuery = e.target.value;
    const caret = e.target.selectionStart || e.target.value.length;
    renderThemeChips(classifyState.lastSummary);
    const inp = document.getElementById("theme-dd-search");
    if (inp) {
      inp.focus();
      try {
        inp.setSelectionRange(caret, caret);
      } catch {
        // ignore selection range errors
      }
    }
  });
}

function updateQueueScrollHint() {
  const list = document.getElementById("classify-queue");
  const hint = document.getElementById("queue-scroll-hint");
  if (!list || !hint) return;
  const remaining = list.scrollHeight - list.scrollTop - list.clientHeight;
  const hasMoreBelow = list.scrollHeight > list.clientHeight + 4 && remaining > 8;
  hint.classList.toggle("hidden", !hasMoreBelow);
}

function renderQueue() {
  const list = document.getElementById("classify-queue");
  const countEl = document.getElementById("queue-count");
  if (!list) return;
  if (countEl) countEl.textContent = String(classifyState.items.length);

  if (!classifyState.items.length) {
    list.innerHTML = `<div class="flat-empty">${tHtml("classify.empty")}</div>`;
    return;
  }

  list.innerHTML = classifyState.items
    .map((item) => {
      const selected = String(item.id) === String(classifyState.selectedId);
      const hasP = (item.priority_flags || []).length > 0;
      const isAbstention = !(item.themes || []).length;
      const isUnresolved = item.adjudication_status === "unresolved";
      const snippet = String(item.text || "")
        .split(/\r?\n/)[0]
        .trim()
        .slice(0, 72);

      const dotCls = hasP
        ? "dot-priority"
        : isUnresolved
          ? "dot-review"
          : isAbstention
            ? "dot-abstention"
            : "dot-ok";

      const tagText = hasP
        ? "Ưu tiên"
        : isUnresolved
          ? "Chưa chốt"
          : isAbstention
            ? "Chưa gán"
            : getSentimentLabel(item.sentiment_hint);

      return `
        <button type="button" class="queue-item ${selected ? "selected" : ""}" data-select-id="${item.id}">
          <div class="queue-item-top">
            <span class="mono queue-id"><span class="status-dot ${dotCls}"></span>${escapeHtml(item.record_id)}</span>
            <span class="queue-tag ${hasP ? "tone-neg" : isUnresolved || isAbstention ? "tone-mix" : sentimentToneClass(item.sentiment_hint)}">${escapeHtml(tagText)}</span>
          </div>
          <div class="queue-snippet">${escapeHtml(snippet || "(Nội dung trống)")}</div>
        </button>
      `;
    })
    .join("");

  list.querySelectorAll("[data-select-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      classifyState.selectedId = btn.dataset.selectId;
      syncDraftFromItem(getSelectedItem());
      renderQueue();
      renderCanvas();
      renderInspector();
    });
  });

  requestAnimationFrame(updateQueueScrollHint);
}

function renderFocusBody(item) {
  if (classifyState.viewMode !== "chat") {
    return `<div class="canvas-prose">${highlightText(item.text, item.evidence)}</div>`;
  }
  const { mainText, quotedBlocks } = splitQuotedLinesForDisplay(item.text);
  const primarySide = item.author_role === "staff" ? "staff" : "customer";
  const primaryLabel =
    item.author_role === "staff"
      ? "Ghi chú nội bộ · Nhân viên"
      : item.author_role === "unknown"
        ? "Chưa rõ vai"
        : `Khách hàng · ${item.customer_key || tText("common.unknown")}`;

  const extraExcluded = (item.excluded_text || "").trim();
  const allQuoted = [...quotedBlocks];
  if (extraExcluded && !allQuoted.length) {
    const cleaned = extraExcluded
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*>\s?/, ""))
      .filter((l) => l.trim().length > 0);
    const headerLine = cleaned[0] || "";
    const hasHeader = /^on\s.+\swrote:$/i.test(headerLine.trim());
    allQuoted.push({
      side: hasHeader ? resolveQuotedSide(headerLine) : "unknown",
      header: hasHeader ? headerLine.trim() : "",
      text: (hasHeader ? cleaned.slice(1) : cleaned).join("\n").trim(),
    });
  }

  const turns = [];
  for (const q of allQuoted) {
    if (!q.text && !q.header) continue;
    const cls = q.side === "staff" ? "turn-staff" : q.side === "customer" ? "turn-customer" : "turn-unknown";
    const lbl =
      q.side === "staff"
        ? "Nhân viên · Trích dẫn cũ"
        : q.side === "customer"
          ? "Khách hàng · Trích dẫn cũ"
          : "Chưa rõ tác giả · Trích dẫn cũ";
    turns.push(`
      <div class="flat-turn ${cls} turn-quoted">
        <div class="turn-meta">${escapeHtml(lbl)}${q.header ? ` <span class="mono">(${escapeHtml(q.header)})</span>` : ""}</div>
        <div class="turn-text">${escapeHtml(q.text)}</div>
      </div>
    `);
  }

  const safeEvidence = (item.evidence || []).filter((e) => e.end <= mainText.length);
  const mainHtml = mainText.length
    ? highlightText(mainText, safeEvidence)
    : `<span class="muted-text">${escapeHtml(tText("intake.empty_text"))}</span>`;

  const isSoloNote = primarySide === "staff" && !allQuoted.length;
  turns.push(`
    <div class="flat-turn ${isSoloNote ? "turn-note" : primarySide === "staff" ? "turn-staff" : "turn-customer"}">
      <div class="turn-meta">${escapeHtml(primaryLabel)}</div>
      <div class="turn-text">${mainHtml}</div>
    </div>
  `);

  return `<div class="flat-thread">${turns.join("")}</div>`;
}

function renderCanvas() {
  const canvas = document.getElementById("classify-canvas");
  if (!canvas) return;
  const item = getSelectedItem();
  if (!item) {
    canvas.innerHTML = `<div class="flat-empty">Chọn một bản ghi ở danh sách bên trái để xem nội dung và trích đoạn bằng chứng.</div>`;
    return;
  }

  const idx = classifyState.items.findIndex((x) => String(x.id) === String(item.id));
  const hasPrev = idx > 0;
  const hasNext = idx >= 0 && idx < classifyState.items.length - 1;
  const scopeVal = item.access_label === "restricted" ? tText("common.restricted") : tText("common.internal");

  const flagsHtml = (item.priority_flags || [])
    .map((f) => `<span class="flat-flag">${escapeHtml(f.rule_id)}: ${escapeHtml(f.keyword)}</span>`)
    .join("");

  const evidenceListHtml = (item.evidence || []).length
    ? item.evidence
        .map((ev) => {
          const isAi = String(ev.label || "").startsWith("ai:");
          const srcLabel = isAi ? "Colab AI" : escapeHtml(tText("classify.src_rules"));
          const rawLbl = String(ev.label || "").replace(/^ai:/, "");
          const dispLbl = ALL_THEMES.includes(rawLbl) ? getThemeLabel(rawLbl) : rawLbl;
          return `<div class="evidence-row"><span class="mono muted-text">[${ev.start}..${ev.end}]</span> <strong>${escapeHtml(dispLbl)}</strong> <span class="muted-text">(${srcLabel})</span>: "${escapeHtml(ev.quote)}"</div>`;
        })
        .join("")
    : `<div class="muted-text">${tHtml("classify.no_evidence")}</div>`;

  const overrideInfo = item.override_at
    ? `<div class="canvas-override-note" title="${escapeHtml(item.override_at)}">Lần sửa nhãn gần nhất: ${escapeHtml(item.override_by_role || "?")} &middot; ${escapeHtml(formatRelativeTime(item.override_at))}${item.override_reason ? escapeHtml(tText("classify.reason_prefix", { reason: item.override_reason })) : ""}</div>`
    : "";

  const statusTags = [
    !(item.themes || []).length ? `<span class="status-pill pill-warn">Chưa gán chủ đề</span>` : "",
    item.adjudication_status === "unresolved" ? `<span class="status-pill pill-warn">Chưa chốt (Trọng tài)</span>` : "",
  ].join("");

  canvas.innerHTML = `
    <div class="canvas-meta-line">
      <strong class="mono">${escapeHtml(item.record_id)} (v${escapeHtml(item.record_version)})</strong>
      <span>&middot;</span>
      <span>${escapeHtml(scopeVal)}</span>
      <span>&middot;</span>
      <span class="mono">${escapeHtml(item.customer_key || tText("common.unknown"))}</span>
      <span>&middot;</span>
      <span class="mono">${escapeHtml(item.case_key || tText("common.unknown"))}</span>
      <span>&middot;</span>
      <span class="${sentimentToneClass(item.sentiment_hint)}">${escapeHtml(getSentimentLabel(item.sentiment_hint))}</span>
    </div>

    ${flagsHtml || statusTags ? `<div class="canvas-flags">${flagsHtml}${statusTags}</div>` : ""}

    <div class="canvas-content">
      ${renderFocusBody(item)}
    </div>

    <details class="canvas-accordion">
      <summary>Chi tiết phạm vi trích đoạn <span class="mono">(${(item.evidence || []).length})</span></summary>
      <div class="evidence-list">${evidenceListHtml}</div>
    </details>

    ${overrideInfo}

    <div class="canvas-pager">
      <button type="button" id="btn-prev-item" class="flat-btn mono" title="Bản ghi trước (←)" ${hasPrev ? "" : "disabled"}>&larr;</button>
      <span class="mono muted-text" title="Dùng phím ← / → để chuyển nhanh">${idx + 1} / ${classifyState.items.length}</span>
      <button type="button" id="btn-next-item" class="flat-btn mono" title="Bản ghi sau (→)" ${hasNext ? "" : "disabled"}>&rarr;</button>
    </div>
  `;

  document.getElementById("btn-prev-item")?.addEventListener("click", () => navigateRelativeItem(-1));
  document.getElementById("btn-next-item")?.addEventListener("click", () => navigateRelativeItem(1));
}

function navigateRelativeItem(delta) {
  const items = classifyState.items || [];
  if (!items.length) return;
  const idx = items.findIndex((x) => String(x.id) === String(classifyState.selectedId));
  const nextIdx = idx === -1 ? 0 : idx + delta;
  if (nextIdx < 0 || nextIdx >= items.length) return;
  classifyState.selectedId = items[nextIdx].id;
  syncDraftFromItem(getSelectedItem());
  renderQueue();
  renderCanvas();
  renderInspector();
  document
    .querySelector(`.queue-item[data-select-id="${classifyState.selectedId}"]`)
    ?.scrollIntoView({ block: "nearest" });
}

function renderInspector() {
  const box = document.getElementById("classify-inspector");
  const idEl = document.getElementById("inspector-id");
  if (!box) return;
  const item = getSelectedItem();
  if (!item) {
    if (idEl) idEl.textContent = "--";
    box.innerHTML = `<div class="flat-empty">Chưa có bản ghi nào được chọn.</div>`;
    return;
  }
  if (idEl) idEl.textContent = item.record_id;

  const checklistRows = ALL_THEMES.map((t) => {
    const checked = classifyState.draftThemes.includes(t);
    const sent = classifyState.draftAspects[t] || classifyState.draftSentiment || "neutral";
    return `
      <div class="insp-check-row ${checked ? "is-checked" : ""}">
        <label class="insp-theme-check">
          <input type="checkbox" data-insp-cb="${escapeHtml(t)}" ${checked ? "checked" : ""}>
          <span class="insp-theme-name">${escapeHtml(getThemeLabel(t))}</span>
        </label>
        <select class="insp-sent-select ${sentimentToneClass(sent)} ${checked ? "" : "hidden"}" data-insp-sent="${escapeHtml(t)}">
          <option value="negative" ${sent === "negative" ? "selected" : ""}>${escapeHtml(getSentimentLabel("negative"))}</option>
          <option value="positive" ${sent === "positive" ? "selected" : ""}>${escapeHtml(getSentimentLabel("positive"))}</option>
          <option value="mixed" ${sent === "mixed" ? "selected" : ""}>${escapeHtml(getSentimentLabel("mixed"))}</option>
          <option value="neutral" ${sent === "neutral" ? "selected" : ""}>${escapeHtml(getSentimentLabel("neutral"))}</option>
        </select>
      </div>
    `;
  }).join("");

  box.innerHTML = `
    <div class="insp-section">
      <div class="insp-label">Chủ đề &amp; cảm xúc</div>
      <div class="insp-checklist">${checklistRows}</div>
    </div>

    <div class="insp-section insp-section-bottom">
      <label class="insp-field">
        <span class="insp-label">Cảm xúc chung</span>
        <select id="insp-overall-sent" class="flat-select ${sentimentToneClass(classifyState.draftSentiment)}">
          <option value="negative" ${classifyState.draftSentiment === "negative" ? "selected" : ""}>${escapeHtml(getSentimentLabel("negative"))}</option>
          <option value="positive" ${classifyState.draftSentiment === "positive" ? "selected" : ""}>${escapeHtml(getSentimentLabel("positive"))}</option>
          <option value="mixed" ${classifyState.draftSentiment === "mixed" ? "selected" : ""}>${escapeHtml(getSentimentLabel("mixed"))}</option>
          <option value="neutral" ${classifyState.draftSentiment === "neutral" ? "selected" : ""}>${escapeHtml(getSentimentLabel("neutral"))}</option>
        </select>
      </label>

      <label class="insp-field insp-field-grow">
        <span class="insp-label">Lý do sửa nhãn</span>
        <textarea id="insp-reason" class="flat-textarea insp-textarea-grow" placeholder="Nhập lý do sửa nhãn (nếu có)...">${escapeHtml(classifyState.draftReason)}</textarea>
      </label>

      <div class="insp-actions-pin">
        <div class="insp-field">
          <span class="insp-label">Trạng thái rà soát (Trọng tài)</span>
          <div class="insp-status-toggle" role="group" aria-label="Trạng thái rà soát">
            <button type="button" class="insp-status-btn is-unresolved ${classifyState.draftUnresolved ? "active" : ""}" data-insp-status="unresolved">Chưa chốt</button>
            <button type="button" class="insp-status-btn is-resolved ${!classifyState.draftUnresolved ? "active" : ""}" data-insp-status="resolved">Đã chốt</button>
          </div>
        </div>

        <button type="button" id="btn-save-inspector" class="btn btn-ok" style="width:100%; display:inline-flex; align-items:center; justify-content:center; gap:6px;" title="Lưu chỉnh sửa nhãn (Ctrl+S)"><span>Lưu chỉnh sửa nhãn</span><span class="mono" style="opacity:0.72; font-size:11px;">(Ctrl+S)</span></button>
      </div>
    </div>
  `;

  box.querySelectorAll("[data-insp-cb]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const t = cb.dataset.inspCb;
      if (cb.checked) {
        if (!classifyState.draftThemes.includes(t)) {
          classifyState.draftThemes.push(t);
          classifyState.draftAspects[t] = classifyState.draftAspects[t] || classifyState.draftSentiment || "neutral";
        }
      } else {
        classifyState.draftThemes = classifyState.draftThemes.filter((x) => x !== t);
        delete classifyState.draftAspects[t];
      }
      renderInspector();
    });
  });

  box.querySelectorAll("[data-insp-sent]").forEach((sel) => {
    sel.addEventListener("change", () => {
      classifyState.draftAspects[sel.dataset.inspSent] = sel.value;
      sel.className = `insp-sent-select ${sentimentToneClass(sel.value)}`;
    });
  });

  document.getElementById("insp-overall-sent")?.addEventListener("change", (e) => {
    classifyState.draftSentiment = e.target.value;
    e.target.className = `flat-select ${sentimentToneClass(e.target.value)}`;
  });

  box.querySelectorAll("[data-insp-status]").forEach((btn) => {
    btn.addEventListener("click", () => {
      classifyState.draftUnresolved = btn.dataset.inspStatus === "unresolved";
      box.querySelectorAll("[data-insp-status]").forEach((b) => {
        b.classList.toggle(
          "active",
          (b.dataset.inspStatus === "unresolved") === classifyState.draftUnresolved
        );
      });
    });
  });

  document.getElementById("insp-reason")?.addEventListener("input", (e) => {
    classifyState.draftReason = e.target.value;
  });

  document.getElementById("btn-save-inspector")?.addEventListener("click", async () => {
    const btn = document.getElementById("btn-save-inspector");
    btn.disabled = true;
    btn.textContent = "Đang lưu...";
    const aspectSentiments = {};
    for (const t of classifyState.draftThemes) {
      aspectSentiments[t] = classifyState.draftAspects[t] || classifyState.draftSentiment || "neutral";
    }
    try {
      await api(`/api/items/${item.id}/themes`, {
        method: "POST",
        body: JSON.stringify({
          themes: classifyState.draftThemes,
          aspect_sentiments: aspectSentiments,
          sentiment_hint: classifyState.draftSentiment,
          reason: classifyState.draftReason,
          adjudication_status: classifyState.draftUnresolved ? "unresolved" : "resolved",
        }),
      });
      showToast(tText("classify.toast_saved", { id: item.record_id }));
      await refreshClassify();
    } catch (err) {
      showToast(err.message, true);
      btn.disabled = false;
      btn.textContent = "Lưu chỉnh sửa nhãn";
    }
  });
}

async function refreshClassify() {
  try {
    const params = new URLSearchParams({ status: "accepted" });
    if (classifyState.filterMode === "priority") params.set("priority_only", "true");
    if (classifyState.filterMode === "abstention") params.set("abstention_only", "true");
    if (classifyState.filterMode === "unresolved") params.set("adjudication_status", "unresolved");
    if (classifyState.theme) params.set("theme", classifyState.theme);
    const rawSearch = classifyState.search.trim();
    const apiSearch = rawSearch.replace(/^(id|kh):/i, "").trim();
    if (apiSearch) params.set("search", apiSearch);

    const [summary, data, evalData] = await Promise.all([
      api("/api/summary?mode=internal"),
      api(`/api/items?${params.toString()}`),
      api("/api/evaluation"),
    ]);

    renderEvalBar(evalData);

    const suppressedSet = new Set(
      (summary.themes || []).filter((t) => t.count === null).map((t) => t.theme_name)
    );
    if (summary.unassigned_theme && summary.unassigned_theme.count === null) {
      suppressedSet.add("__unassigned__");
    }
    if (classifyState.theme && suppressedSet.has(classifyState.theme)) {
      classifyState.theme = null;
      return refreshClassify();
    }

    classifyState.lastSummary = summary;
    renderThemeChips(summary);
    renderStatusDropdown();

    let fetched = data.items || [];
    if (/^id:/i.test(rawSearch) && apiSearch) {
      const q = apiSearch.toLowerCase();
      fetched = fetched.filter((x) => String(x.record_id || "").toLowerCase().includes(q));
    } else if (/^kh:/i.test(rawSearch) && apiSearch) {
      const q = apiSearch.toLowerCase();
      fetched = fetched.filter((x) => String(x.customer_key || "").toLowerCase().includes(q));
    }
    classifyState.items = fetched;
    const stillExists = classifyState.items.some((x) => String(x.id) === String(classifyState.selectedId));
    if (!stillExists) {
      classifyState.selectedId = classifyState.items.length ? classifyState.items[0].id : null;
    }
    syncDraftFromItem(getSelectedItem());
    renderQueue();
    renderCanvas();
    renderInspector();
  } catch (err) {
    showToast(err.message, true);
  }
}

const debouncedRefreshClassify = debounce(refreshClassify, 220);
const searchInputEl = document.getElementById("search-input");

function openSearchDropdown() {
  classifyState.searchSuggestOpen = true;
  classifyState.themeDdOpen = false;
  classifyState.statusDdOpen = false;
  renderThemeChips(classifyState.lastSummary);
  renderStatusDropdown();
  renderSearchSuggestions();
  searchInputEl?.focus();
  searchInputEl?.select();
}

document.getElementById("btn-search-toggle")?.addEventListener("click", (e) => {
  e.stopPropagation();
  if (classifyState.searchSuggestOpen) {
    classifyState.searchSuggestOpen = false;
    renderSearchSuggestions();
  } else {
    openSearchDropdown();
  }
});

searchInputEl?.addEventListener("input", (e) => {
  classifyState.search = e.target.value;
  renderSearchSuggestions();
  debouncedRefreshClassify();
});

document.getElementById("btn-clear-search")?.addEventListener("click", (e) => {
  e.stopPropagation();
  if (searchInputEl) {
    searchInputEl.value = "";
    searchInputEl.focus();
  }
  classifyState.search = "";
  renderSearchSuggestions();
  refreshClassify();
});

document.getElementById("btn-theme-dd")?.addEventListener("click", (e) => {
  e.stopPropagation();
  classifyState.themeDdOpen = !classifyState.themeDdOpen;
  classifyState.statusDdOpen = false;
  classifyState.searchSuggestOpen = false;
  renderSearchSuggestions();
  renderStatusDropdown();
  renderThemeChips(classifyState.lastSummary);
  if (classifyState.themeDdOpen) {
    document.getElementById("theme-dd-search")?.focus();
  }
});

document.getElementById("btn-status-dd")?.addEventListener("click", (e) => {
  e.stopPropagation();
  classifyState.statusDdOpen = !classifyState.statusDdOpen;
  classifyState.themeDdOpen = false;
  classifyState.searchSuggestOpen = false;
  renderSearchSuggestions();
  renderThemeChips(classifyState.lastSummary);
  renderStatusDropdown();
});

document.querySelectorAll(".view-toggle [data-view]").forEach((btn) => {
  btn.classList.toggle("active", btn.dataset.view === classifyState.viewMode);
  btn.addEventListener("click", () => {
    classifyState.viewMode = btn.dataset.view || "chat";
    try {
      localStorage.setItem("voc_classify_view", classifyState.viewMode);
    } catch {
      // ignore storage failure
    }
    document.querySelectorAll(".view-toggle [data-view]").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === classifyState.viewMode);
    });
    renderCanvas();
  });
});

document.addEventListener("click", (e) => {
  if (classifyState.addThemeOpen && !e.target.closest("#insp-add-anchor")) {
    classifyState.addThemeOpen = false;
    renderInspector();
  }
  if (classifyState.themeDdOpen && !e.target.closest("#theme-dd-anchor")) {
    classifyState.themeDdOpen = false;
    renderThemeChips(classifyState.lastSummary);
  }
  if (classifyState.statusDdOpen && !e.target.closest("#status-dd-anchor")) {
    classifyState.statusDdOpen = false;
    renderStatusDropdown();
  }
  if (classifyState.searchSuggestOpen && !e.target.closest("#search-anchor")) {
    classifyState.searchSuggestOpen = false;
    renderSearchSuggestions();
  }
});

document.addEventListener("keydown", (e) => {
  const tag = (e.target && e.target.tagName) || "";
  const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    const saveBtn = document.getElementById("btn-save-inspector");
    if (saveBtn && !saveBtn.disabled) saveBtn.click();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openSearchDropdown();
    return;
  }
  if (e.key === "/" && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    openSearchDropdown();
    return;
  }
  if (e.key === "ArrowLeft" && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    navigateRelativeItem(-1);
    return;
  }
  if (e.key === "ArrowRight" && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    navigateRelativeItem(1);
    return;
  }
  if (e.key === "Escape") {
    if (classifyState.addThemeOpen) {
      classifyState.addThemeOpen = false;
      renderInspector();
    }
    if (classifyState.themeDdOpen) {
      classifyState.themeDdOpen = false;
      renderThemeChips(classifyState.lastSummary);
    }
    if (classifyState.statusDdOpen) {
      classifyState.statusDdOpen = false;
      renderStatusDropdown();
    }
    if (classifyState.searchSuggestOpen) {
      classifyState.searchSuggestOpen = false;
      renderSearchSuggestions();
    }
  }
});

document.getElementById("classify-queue")?.addEventListener("scroll", updateQueueScrollHint, { passive: true });
window.addEventListener("resize", updateQueueScrollHint);

mountTopbar("classification", refreshClassify);
refreshClassify();
