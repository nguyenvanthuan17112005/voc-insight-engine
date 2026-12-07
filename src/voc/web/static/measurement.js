// Nâng cấp bởi: Minh_Trung
function formatSuppressionReason(reason) {
  if (reason === "below_k5") return "k < 5";
  if (reason === "overall_below_k5") return "total k < 5";
  if (reason === "complementary") return "comp";
  return reason || "k < 5";
}

// [RFP: SEC 04] Chế độ xem do server tự quyết định theo vai trò (Reviewer/Admin -> internal; Analyst -> bị cưỡng chế shared).
async function refreshMeasurement() {
  try {
    const [summary, groupData] = await Promise.all([
      api("/api/summary?mode=internal"),
      api("/api/groups?include_reversed=true"),
    ]);

    const sharedEnforced = summary.view_mode === "shared";
    const modeBadge = document.getElementById("measure-view-badge");
    if (modeBadge) {
      const roleLabel = escapeHtml(String(summary.role || (sharedEnforced ? "analyst" : "admin")).toUpperCase());
      if (sharedEnforced) {
        modeBadge.className = "badge badge-quarantine mono";
        modeBadge.innerHTML = tHtml("measure.view_mode_shared", { role: roleLabel }, true);
      } else {
        modeBadge.className = "badge badge-status-approved mono";
        modeBadge.innerHTML = tHtml("measure.view_mode_internal", { role: roleLabel }, true);
      }
    }
    renderSec04Grid("sec04-grid", summary.disclosure);

    document.getElementById("m-items").textContent = summary.units.items;
    document.getElementById("m-cases").textContent = summary.units.cases;
    document.getElementById("m-unk-cases").textContent = `Unknown case: ${summary.units.unknown_case_items}`;
    document.getElementById("m-customers").textContent = summary.units.known_customers;
    document.getElementById("m-unk-cust").textContent = `Unknown customer: ${summary.units.unknown_customer_items}`;
    document.getElementById("m-nps").textContent = summary.nps === null ? "N/A" : summary.nps;
    document.getElementById("m-nps-sub").textContent =
      `P(9-10): ${summary.nps_breakdown.promoters} | N(7-8): ${summary.nps_breakdown.passives} | D(0-6): ${summary.nps_breakdown.detractors}`;

    const csatEl = document.getElementById("m-csat");
    const csatSub = document.getElementById("m-csat-sub");
    if (csatEl && csatSub) {
      if (summary.csat) {
        csatEl.textContent = `${summary.csat.score_pct}%`;
        csatSub.innerHTML = tHtml("measure.kpi_csat_sub", {
          min: summary.csat.satisfied_min,
          sat: summary.csat.satisfied,
          el: summary.csat.eligible,
          scale: summary.csat.scale,
        });
      } else {
        csatEl.textContent = "N/A";
        csatSub.innerHTML = tHtml("measure.kpi_csat_empty");
      }
    }

    document.getElementById("m-priority").textContent = summary.priority_count;

    renderThemeSentimentBars(summary.themes || [], sharedEnforced);
    renderChannelMixBars(summary.channel_mix || [], sharedEnforced);
    renderNpsBreakdownBars(summary.nps_breakdown || {}, summary.rating_count || 0);

    const tbody = document.getElementById("theme-table-body");
    tbody.innerHTML = summary.themes.map((t) => {
      const hidden = t.count === null || (sharedEnforced && t.suppressed);
      const reason = escapeHtml(formatSuppressionReason(t.suppression_reason));
      const statusBadge = t.suppressed
        ? `<span class="badge badge-quarantine">${
            sharedEnforced
              ? tHtml("measure.sec04_badge_shared_hidden", { reason }, true)
              : tHtml("measure.sec04_badge_internal_warn", { reason }, true)
          }</span>`
        : `<span class="badge badge-status-approved">${tHtml("measure.sec04_badge_ok", {}, true)}</span>`;
      return `
        <tr>
          <td>${escapeHtml(getThemeLabel(t.theme_name))}</td>
          <td class="mono">${hidden ? "[SUPPRESSED]" : t.count}</td>
          <td class="mono">${hidden ? "[SUPPRESSED]" : (t.share_pct === null ? "N/A" : `${t.share_pct}%`)}</td>
          <td class="mono">${hidden ? "< 5 / COMP" : t.distinct_customers}</td>
          <td>${statusBadge}</td>
        </tr>
      `;
    }).join("");

    const pBody = document.getElementById("period-table-body");
    const periods = summary.disclosure.periods || [];
    if (!periods.length) {
      pBody.innerHTML = `<tr><td colspan="4" class="empty-state">${tHtml("measure.period_empty")}</td></tr>`;
    } else {
      pBody.innerHTML = periods.map((p) => `
        <tr>
          <td class="mono">${escapeHtml(p.period)}</td>
          <td class="mono">${p.distinct_customers === null ? "[SUPPRESSED]" : p.distinct_customers}</td>
          <td>${p.suppressed ? '<span class="badge badge-quarantine">BLOCKED (&lt; 5)</span>' : '<span class="badge badge-status-approved">PASS</span>'}</td>
          <td>${p.diff_safe ? '<span class="badge badge-status-approved">SAFE</span>' : '<span class="badge badge-quarantine">DIFF_RISK</span>'}</td>
        </tr>
      `).join("");
    }

    renderTrends(summary.trends);
    renderGroups(groupData, summary.can_view_restricted);
  } catch (err) {
    showToast(err.message, true);
  }
}

function renderThemeSentimentBars(themes, sharedEnforced) {
  const box = document.getElementById("theme-sentiment-bars");
  if (!box) return;
  if (!themes.length) {
    box.innerHTML = `<div class="empty-state">${tHtml("measure.theme_bars_empty")}</div>`;
    return;
  }

  const visibleCounts = themes
    .filter((t) => t.count !== null && !(sharedEnforced && t.suppressed))
    .map((t) => t.count || 0);
  const maxCount = Math.max(1, ...visibleCounts);

  box.innerHTML = themes
    .map((t) => {
      const locked = t.count === null || t.sentiment_breakdown === null || (sharedEnforced && t.suppressed);
      const label = `${escapeHtml(getThemeLabel(t.theme_name))} <span class="mono" style="color:var(--muted); font-size:11px;">(${escapeHtml(t.theme_name)})</span>`;
      if (locked) {
        const reason = formatSuppressionReason(t.suppression_reason);
        return `
          <div class="vbar-row">
            <div class="vbar-head">
              <span>${label}</span>
              <span class="mono vbar-locked-label">LOCKED SEC 04 (${escapeHtml(reason)})</span>
            </div>
            <div class="vbar-track vbar-track-locked" title="${escapeHtml(tText("measure.locked_tip"))}"></div>
          </div>
        `;
      }

      const sb = t.sentiment_breakdown || { positive: 0, neutral: 0, mixed: 0, negative: 0 };
      const count = t.count || 0;
      const shareStr = t.share_pct === null ? "0%" : `${t.share_pct}%`;
      const posW = (sb.positive / maxCount) * 100;
      const neuW = (sb.neutral / maxCount) * 100;
      const mixW = (sb.mixed / maxCount) * 100;
      const negW = (sb.negative / maxCount) * 100;
      const titleTip = `${getSentimentLabel("positive")}: ${sb.positive} | ${getSentimentLabel("neutral")}: ${sb.neutral} | ${getSentimentLabel("mixed")}: ${sb.mixed} | ${getSentimentLabel("negative")}: ${sb.negative}`;

      return `
        <div class="vbar-row">
          <div class="vbar-head">
            <span>${label}</span>
            <span class="mono vbar-metric">${count} items (${shareStr})</span>
          </div>
          <div class="vbar-track" title="${escapeHtml(titleTip)}">
            ${posW > 0 ? `<div class="vseg-pos" style="width:${posW.toFixed(2)}%"></div>` : ""}
            ${neuW > 0 ? `<div class="vseg-neu" style="width:${neuW.toFixed(2)}%"></div>` : ""}
            ${mixW > 0 ? `<div class="vseg-mix" style="width:${mixW.toFixed(2)}%"></div>` : ""}
            ${negW > 0 ? `<div class="vseg-neg" style="width:${negW.toFixed(2)}%"></div>` : ""}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderChannelMixBars(channels, sharedEnforced) {
  const box = document.getElementById("channel-mix-bars");
  if (!box) return;
  if (!channels.length) {
    box.innerHTML = `<div class="empty-state">${tHtml("measure.channel_bars_empty")}</div>`;
    return;
  }

  const visibleCounts = channels
    .filter((c) => c.count !== null && !(sharedEnforced && c.suppressed))
    .map((c) => c.count || 0);
  const maxCount = Math.max(1, ...visibleCounts);

  box.innerHTML = channels
    .map((c) => {
      const locked = c.count === null || (sharedEnforced && c.suppressed);
      if (locked) {
        const reason = formatSuppressionReason(c.suppression_reason);
        return `
          <div class="vbar-row">
            <div class="vbar-head">
              <span class="mono">${escapeHtml(c.channel)}</span>
              <span class="mono vbar-locked-label">LOCKED SEC 04 (${escapeHtml(reason)})</span>
            </div>
            <div class="vbar-track vbar-track-locked"></div>
          </div>
        `;
      }
      const w = ((c.count || 0) / maxCount) * 100;
      return `
        <div class="vbar-row">
          <div class="vbar-head">
            <span class="mono">${escapeHtml(c.channel)}</span>
            <span class="mono">${c.count} (${c.share_pct ?? 0}%)</span>
          </div>
          <div class="vbar-track">
            <div class="vseg-acc" style="width:${w.toFixed(2)}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderNpsBreakdownBars(breakdown, totalValid) {
  const box = document.getElementById("nps-breakdown-bars");
  if (!box) return;
  if (!totalValid) {
    box.innerHTML = `<div class="empty-state">${tHtml("measure.nps_bars_empty")}</div>`;
    return;
  }
  const p = breakdown.promoters || 0;
  const n = breakdown.passives || 0;
  const d = breakdown.detractors || 0;
  const rows = [
    { label: "Promoters (9-10)", count: p, cls: "vseg-pos" },
    { label: "Passives (7-8)", count: n, cls: "vseg-mix" },
    { label: "Detractors (0-6)", count: d, cls: "vseg-neg" },
  ];
  box.innerHTML = rows
    .map((r) => {
      const pct = ((r.count / totalValid) * 100).toFixed(1);
      return `
        <div class="vbar-row">
          <div class="vbar-head">
            <span>${r.label}</span>
            <span class="mono">${r.count} (${pct}%)</span>
          </div>
          <div class="vbar-track">
            <div class="${r.cls}" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderTrends(trends) {
  const noteEl = document.getElementById("trend-meta-note");
  const box = document.getElementById("trend-chart-box");
  if (!box) return;
  const series = (trends && trends.series) || [];
  if (noteEl && trends) {
    noteEl.innerHTML = tHtml("measure.trends_meta", {
      n: trends.unknown_date_excluded || 0,
      sb: escapeHtml(trends.has_series_break ? tText("measure.trends_sb_yes") : tText("measure.trends_sb_no")),
    });
  }
  if (!series.length) {
    box.innerHTML = `<div class="empty-state">${tHtml("measure.trends_empty")}</div>`;
    return;
  }
  const maxItems = Math.max(1, ...series.map((s) => (s.items === null ? 0 : s.items)));
  box.innerHTML = series
    .map((s) => {
      const hidden = s.items === null;
      const pctWidth = hidden ? 0 : Math.round((s.items / maxItems) * 100);
      const deltaBadge = s.series_break
        ? `<span class="badge badge-quarantine">SERIES BREAK (${escapeHtml((s.series_break_reasons || []).join(", "))})</span>`
        : s.delta_pct !== null && s.delta_pct !== undefined
          ? `<span class="badge">${escapeHtml(tText("measure.trends_vs_prev", { val: `${s.delta_pct >= 0 ? "+" : ""}${s.delta_pct}` }))}</span>`
          : `<span class="badge">${escapeHtml(tText("measure.trends_base"))}</span>`;
      return `
        <div class="item-card" style="margin-bottom:8px; padding:10px;">
          <div class="item-meta">
            <strong class="mono">${escapeHtml(s.period)}</strong>
            <span>Items: ${hidden ? "[SUPPRESSED]" : s.items} | Cases: ${hidden ? "[SUPPRESSED]" : s.cases}</span>
            ${deltaBadge}
          </div>
          <div class="theme-bar-bg"><div class="theme-bar-fill" style="width:${pctWidth}%"></div></div>
          <div class="subtitle" style="font-size:11px; margin-top:4px;">
            ${escapeHtml(tText("measure.trends_channels", { c: (s.channels || []).join(", "), s: (s.schemas || []).join(", ") }))}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderGroups(groupData, canManage) {
  const box = document.getElementById("groups-container");
  if (!box) return;
  const suggestions = (groupData && groupData.suggestions) || [];
  const groups = (groupData && groupData.groups) || [];
  let html = "";

  if (suggestions.length) {
    html += `<div class="subtitle" style="margin-bottom:6px;"><strong>${tHtml("measure.groups_sug_title", { n: suggestions.length }, true)}</strong></div>`;
    html += suggestions
      .map(
        (s, idx) => `
        <div class="item-card" style="margin-bottom:8px; padding:10px;">
          <div class="item-meta">
            <strong>${escapeHtml(s.suggested_type)}</strong>
            <span class="mono">${escapeHtml(s.member_record_ids.join(", "))}</span>
          </div>
          <div class="subtitle" style="font-size:11px; margin-bottom:6px;">${escapeHtml(s.reason)}</div>
          <button class="btn btn-ok btn-sm" data-approve-sug="${idx}" ${canManage ? "" : "disabled"}>${escapeHtml(tText("measure.groups_confirm_btn"))}</button>
        </div>
      `
      )
      .join("");
  }

  if (groups.length) {
    html += `<div class="subtitle" style="margin:8px 0 6px;"><strong>${tHtml("measure.groups_approved_title", { n: groups.length }, true)}</strong></div>`;
    html += groups
      .map(
        (g) => `
        <div class="item-card" style="margin-bottom:8px; padding:10px;">
          <div class="item-meta">
            <strong class="mono">${escapeHtml(g.group_id)} (${escapeHtml(g.group_type)})</strong>
            <span class="badge ${g.status === "active" ? "badge-status-approved" : "badge-quarantine"}">${escapeHtml(g.status.toUpperCase())}</span>
          </div>
          <div class="subtitle" style="font-size:11px; margin-bottom:6px;">
            ${escapeHtml(tText("measure.groups_members", { m: (g.members || []).map((m) => m.record_id || m.item_id).join(", "), r: g.reason }))}
          </div>
          ${g.status === "active" && canManage ? `<button class="btn btn-danger btn-sm" data-reverse-gid="${escapeHtml(g.group_id)}">${escapeHtml(tText("measure.groups_reverse_btn"))}</button>` : ""}
        </div>
      `
      )
      .join("");
  }

  if (!html) {
    html = `<div class="empty-state">${tHtml("measure.groups_empty")}</div>`;
  }
  box.innerHTML = html;

  box.querySelectorAll("[data-approve-sug]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sug = suggestions[Number(btn.dataset.approveSug)];
      try {
        await api("/api/groups", {
          method: "POST",
          body: JSON.stringify({
            item_ids: sug.member_item_ids,
            group_type: sug.suggested_type,
            reason: sug.reason,
          }),
        });
        showToast(tText("measure.groups_toast_ok"));
        await refreshMeasurement();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  box.querySelectorAll("[data-reverse-gid]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api(`/api/groups/${btn.dataset.reverseGid}/reverse`, {
          method: "POST",
          body: JSON.stringify({ reason: "Reversed from 03_MEASURE UI" }),
        });
        showToast(tText("measure.groups_toast_rev", { id: btn.dataset.reverseGid }));
        await refreshMeasurement();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });
}

mountTopbar("measurement", refreshMeasurement);
refreshMeasurement();
