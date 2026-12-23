import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Download, Eye, Loader2, Plus, RefreshCw, Search } from "lucide-react";
import { EmptyWaveState, VoiceWaveLoader } from "@/components/loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionDecisionDialog, type DecisionPayload, type DecisionTarget } from "@/components/ActionDecisionDialog";
import { apiRequest, downloadAuthorizedFile, formatDateTimeVn, THEME_LABELS } from "@/lib/api";
import { STATUS_LABEL, humanizeBackendText, label } from "@/lib/labels";
import { formatNumberVi, sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface ReportsViewProps {
  role: RoleType;
  tab: "reports" | "actions";
  onTab: (tab: "reports" | "actions") => void;
  reportsData: any;
  actionsList: any[];
  loading?: boolean;
  error?: string;
  onInspectRecord?: (recordId: string) => void;
  onReload: () => void;
  onToast: (msg: string) => void;
}

interface ClaimSpan {
  record_id: string;
  sentiment?: string;
}

function ClaimEvidence({
  title,
  spans,
  onInspect,
}: {
  title: string;
  spans: ClaimSpan[];
  onInspect?: (recordId: string) => void;
}) {
  if (spans.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-soft">{title}:</span>
      {spans.map((sp) => (
        <button
          key={sp.record_id}
          type="button"
          disabled={!onInspect}
          onClick={() => onInspect?.(sp.record_id)}
          title={`Mở phản hồi gốc ${sp.record_id}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs font-medium text-ink transition hover:border-emerald-600 hover:text-emerald-800 dark:hover:border-emerald-400 dark:hover:text-emerald-300"
        >
          <Eye className="h-3 w-3" aria-hidden="true" />
          {sp.record_id}
          {sp.sentiment && <span className="font-normal">· {sentimentLabelVi(sp.sentiment)}</span>}
        </button>
      ))}
    </div>
  );
}

function formatReportCode(r: any): string {
  const raw = r?.report_id || r?.id;
  if (!raw) return "BC-0000";
  const s = String(raw);
  if (s.startsWith("BC-")) return s;
  return /^\d+$/.test(s) ? `BC-${s.padStart(4, "0")}` : s;
}

function actionStatusVi(status: string): { label: string; variant: "positive" | "mixed" | "neutral" } {
  if (status === "outcome_reviewed") return { label: "Đã đánh giá kết quả", variant: "positive" };
  if (status === "implemented") return { label: "Đã triển khai", variant: "positive" };
  if (status === "accepted") return { label: "Đã tiếp nhận", variant: "mixed" };
  if (status === "deferred") return { label: "Tạm hoãn", variant: "mixed" };
  if (status === "rejected") return { label: "Đã từ chối", variant: "neutral" };
  if (status === "proposed") return { label: "Đề xuất mới", variant: "neutral" };
  return { label: status, variant: "neutral" };
}

type ActionDecision = "accepted" | "deferred" | "rejected" | "implemented" | "outcome_reviewed";

const CLOSED_ACTION_STATUSES = new Set(["rejected", "outcome_reviewed", "completed"]);
const DUE_SOON_DAYS = 7;

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatReviewDate(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Chưa đặt";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Số ngày từ hôm nay tới ngày review (âm = đã quá hạn); null khi không cần nhắc. */
function reviewDaysLeft(a: any, today: string): number | null {
  if (CLOSED_ACTION_STATUSES.has(a.status)) return null;
  const iso = String(a.review_date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export function ReportsView({
  role,
  tab,
  onTab,
  reportsData,
  actionsList,
  loading = false,
  error = "",
  onInspectRecord,
  onReload,
  onToast,
}: ReportsViewProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "under_review" | "approved" | "rejected" | "superseded">("all");
  const [reportQuery, setReportQuery] = useState("");
  const [claimQuery, setClaimQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<
    "all" | "overdue" | "proposed" | "accepted" | "deferred" | "rejected" | "implemented" | "outcome_reviewed"
  >("all");

  const [generating, setGenerating] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [addingAction, setAddingAction] = useState(false);
  const [updatingActionId, setUpdatingActionId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [actTheme, setActTheme] = useState("response_time");
  const [actProposal, setActProposal] = useState("");
  const [actOwner, setActOwner] = useState("");
  const [actEvId, setActEvId] = useState("");
  const [actReviewDate, setActReviewDate] = useState("");
  const [decisionTarget, setDecisionTarget] = useState<DecisionTarget | null>(null);
  const [decisionError, setDecisionError] = useState("");
  const today = todayIso();

  const isReadOnly = false;
  const allReports: any[] = reportsData?.reports || [];
  const bundle = reportsData?.latest_bundle || null;

  const [selectedReportKey, setSelectedReportKey] = useState<string>(() =>
    allReports[0] ? String(allReports[0].id ?? allReports[0].report_id ?? "") : ""
  );

  useEffect(() => {
    if (!selectedReportKey && allReports.length > 0) {
      setSelectedReportKey(String(allReports[0].id ?? allReports[0].report_id ?? ""));
    }
  }, [allReports, selectedReportKey]);

  const selectedReport = useMemo(() => {
    if (!allReports.length) return null;
    return (
      allReports.find((r) => String(r.id ?? r.report_id ?? "") === selectedReportKey) ||
      allReports[0]
    );
  }, [allReports, selectedReportKey]);

  const activeUnits = useMemo(() => {
    const s = selectedReport?.summary?.units;
    if (s && (s.items !== undefined || s.item_count !== undefined)) {
      return {
        item_count: s.item_count ?? s.items ?? 0,
        known_case_count: s.known_case_count ?? s.cases ?? 0,
        known_customer_count: s.known_customer_count ?? s.known_customers ?? 0,
        priority_flagged_items: s.priority_flagged_items ?? selectedReport?.summary?.priority_count ?? 0,
        needs_review_items: s.needs_review_items ?? selectedReport?.summary?.review_counts?.pending ?? 0,
        reviewed_coverage_pct: bundle?.units?.reviewed_coverage_pct ?? 0,
      };
    }
    return bundle?.units || {};
  }, [selectedReport, bundle]);

  const activeClaims = useMemo(() => {
    const raw = selectedReport?.structured?.customer_allegations;
    if (!Array.isArray(raw)) return [];
    return raw.map((cl: any, idx: number) => ({
      claim_id: String(cl.claim_id || `CLM-${String(idx + 1).padStart(2, "0")}`),
      statement: String(cl.statement || ""),
      evidence: (cl.evidence_spans || []) as ClaimSpan[],
      counter: (cl.counter_examples || []) as ClaimSpan[],
    }));
  }, [selectedReport]);

  const openActionsCount = actionsList.filter(
    (a) => a.status !== "implemented" && a.status !== "outcome_reviewed" && a.status !== "rejected"
  ).length;

  const filteredClaims = useMemo(() => {
    const q = claimQuery.trim().toLowerCase();
    if (!q) return activeClaims;
    return activeClaims.filter(
      (c) =>
        c.statement.toLowerCase().includes(q) ||
        c.claim_id.toLowerCase().includes(q) ||
        [...c.evidence, ...c.counter].some((sp) => sp.record_id.toLowerCase().includes(q))
    );
  }, [activeClaims, claimQuery]);

  const filteredReports = useMemo(() => {
    const q = reportQuery.trim().toLowerCase();
    return allReports.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        formatReportCode(r).toLowerCase().includes(q) ||
        String(r.title || "").toLowerCase().includes(q) ||
        String(r.named_owner || "").toLowerCase().includes(q)
      );
    });
  }, [allReports, statusFilter, reportQuery]);

  const overdueActionCount = useMemo(
    () => actionsList.filter((a) => (reviewDaysLeft(a, today) ?? 0) < 0).length,
    [actionsList, today]
  );

  const filteredActions = useMemo(() => {
    const list =
      actionFilter === "all"
        ? actionsList
        : actionFilter === "overdue"
          ? actionsList.filter((a) => (reviewDaysLeft(a, today) ?? 0) < 0)
          : actionsList.filter((a) => a.status === actionFilter);
    // Hành động quá hạn review lên đầu, sau đó tới hạn sớm nhất.
    return [...list].sort((x, y) => {
      const dx = reviewDaysLeft(x, today);
      const dy = reviewDaysLeft(y, today);
      return (dx ?? Number.MAX_SAFE_INTEGER) - (dy ?? Number.MAX_SAFE_INTEGER);
    });
  }, [actionsList, actionFilter, today]);

  if (loading && !reportsData) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-xl bg-slate-200/70 dark:bg-zinc-800" />
        <div className="h-64 animate-pulse rounded-xl bg-slate-200/70 dark:bg-zinc-800" />
      </div>
    );
  }

  if (error && !reportsData) {
    return (
      <div className="ui-card flex flex-wrap items-center justify-between gap-3 border-rose-200 bg-rose-50/80 p-5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
        <span>Không thể tải dữ liệu báo cáo: {error}</span>
        <Button size="sm" onClick={onReload}>
          <RefreshCw className="h-3.5 w-3.5" /> Thử lại
        </Button>
      </div>
    );
  }

  const handleGenerateReport = async () => {
    if (isReadOnly || role === "analyst") return;
    setGenerating(true);
    try {
      const created = await apiRequest<any>("/api/reports/generate", role, { method: "POST" });
      if (created?.id != null) setSelectedReportKey(String(created.id));
      onToast(VI_WORKSPACE.app.createdDraftReport);
      onReload();
    } catch (e: any) {
      onToast(`Lỗi: ${e.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleTransitionReport = async (reportId: string, targetStatus: "under_review" | "approved" | "rejected") => {
    setApprovingId(reportId);
    try {
      await apiRequest(`/api/reports/${reportId}/transition`, role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: targetStatus,
          named_owner: "Quản lý Song Nhật",
          reason: `Chuyển trạng thái sang ${label(STATUS_LABEL, targetStatus)}`,
        }),
      });
      onToast(targetStatus === "approved" ? VI_WORKSPACE.app.approvedReport(reportId) : `Đã chuyển báo cáo sang ${label(STATUS_LABEL, targetStatus)}.`);
      onReload();
    } catch (e: any) {
      onToast(e.message);
      onReload(); // the list on screen was out of date
    } finally {
      setApprovingId(null);
    }
  };

  const handleAddAction = async () => {
    if (isReadOnly) return;
    if (!actProposal.trim()) {
      onToast("Vui lòng nhập mô tả đề xuất hành động.");
      return;
    }
    setAddingAction(true);
    try {
      await apiRequest("/api/actions", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme_name: actTheme,
          title: actProposal.trim(),
          proposal: actProposal.trim(),
          owner: actOwner.trim() || "Chưa gán",
          evidence_ref: actEvId.trim(),
          review_date: actReviewDate,
        }),
      });
      setActProposal("");
      setActOwner("");
      setActEvId("");
      setActReviewDate("");
      setFormOpen(false);
      onToast(VI_WORKSPACE.app.addedAction);
      onReload();
    } catch (e: any) {
      onToast(`Lỗi: ${e.message}`);
    } finally {
      setAddingAction(false);
    }
  };

  const sendActionUpdate = async (actionId: string, payload: Record<string, string>) => {
    setUpdatingActionId(actionId);
    try {
      await apiRequest(`/api/actions/${actionId}`, role, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      onToast(VI_WORKSPACE.app.updatedAction);
      onReload();
      return "";
    } catch (e: any) {
      return String(e?.message || e || "Không cập nhật được hành động.");
    } finally {
      setUpdatingActionId(null);
    }
  };

  const handleUpdateAction = async (a: any, decision: ActionDecision) => {
    if (isReadOnly) return;
    const actionId = String(a.action_id ?? a.id);
    // INS 06 / INS 07: các quyết định và bước triển khai/đánh giá đều cần lý do hoặc bằng chứng → mở hộp thoại.
    setDecisionError("");
    setDecisionTarget({
      actionId,
      title: a.title || a.proposal || "",
      owner: a.owner,
      decision,
      currentReviewDate: a.review_date,
    });
  };

  const confirmDecision = async (payload: DecisionPayload) => {
    if (!decisionTarget) return;
    const body: Record<string, string> = { decision: payload.decision };
    if (payload.reason) body.reason = payload.reason;
    if (payload.review_date) body.review_date = payload.review_date;
    if (payload.outcome_note) body.outcome_note = payload.outcome_note;
    const err = await sendActionUpdate(decisionTarget.actionId, body);
    if (err) setDecisionError(err);
    else setDecisionTarget(null);
  };

  const selectedRawId = selectedReport ? String(selectedReport.id ?? selectedReport.report_id) : "";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-200/60 p-1 max-sm:w-full dark:bg-zinc-800/70">
          {(
            [
              { id: "reports", label: "Báo cáo", n: allReports.length },
              { id: "actions", label: "Hành động đang mở", n: openActionsCount },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => onTab(t.id)}
              className={`min-h-8 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors max-sm:min-h-10 max-sm:flex-1 ${
                tab === t.id ? "bg-white text-ink shadow-2xs dark:bg-zinc-950" : "text-soft hover:text-ink"
              }`}
            >
              {t.label} <span className="ml-1 tabular-nums opacity-75">{formatNumberVi(t.n)}</span>
            </button>
          ))}
        </div>
        {tab === "reports" ? (
          role === "analyst" ? (
            <span className="text-[13px] text-soft">Phân tích viên chỉ xem và xuất báo cáo đã phê duyệt.</span>
          ) : (
            <Button variant="primary" disabled={generating} onClick={handleGenerateReport}>
              {generating ? <VoiceWaveLoader size="sm" label="Đang tạo báo cáo mới" /> : <Plus className="h-4 w-4" />}
              Tạo báo cáo mới
            </Button>
          )
        ) : (
          <Button variant={formOpen ? "default" : "primary"} aria-expanded={formOpen} onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? "Đóng" : <><Plus className="h-4 w-4" /> Thêm hành động</>}
          </Button>
        )}
      </div>

      {tab === "reports" && (
        <>
          <section className="ui-card overflow-hidden" aria-label="Danh sách báo cáo">
            <div className="flex flex-wrap items-center gap-2 p-4">
              <input
                aria-label="Tìm mã báo cáo"
                value={reportQuery}
                onChange={(e) => setReportQuery(e.target.value)}
                placeholder="Tìm mã hoặc phạm vi"
                className="ui-field w-full sm:w-64"
              />
              <select
                aria-label="Lọc trạng thái báo cáo"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="ui-field max-sm:w-full"
              >
                <option value="all">Tất cả trạng thái</option>
                {["draft", "under_review", "approved", "rejected", "superseded"].map((st) => (
                  <option key={st} value={st}>
                    {label(STATUS_LABEL, st)} ({allReports.filter((r) => r.status === st).length})
                  </option>
                ))}
              </select>
            </div>
            {filteredReports.length === 0 ? (
              <EmptyWaveState title={VI_WORKSPACE.reports.emptyReports} />
            ) : (
              <div className="scroll-thin max-h-[28rem] overflow-auto sm:max-h-[21rem]" tabIndex={0} role="region" aria-label="Bảng báo cáo, cuộn để xem thêm">
                <table className="ui-table ui-table-stack">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th>Mã</th>
                      <th>{VI_WORKSPACE.reports.colSnapshot}</th>
                      <th>{VI_WORKSPACE.reports.colStatus}</th>
                      <th>Cập nhật</th>
                      <th aria-label={VI_WORKSPACE.reports.colAction} />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReports.map((r: any) => {
                      const rowId = String(r.id ?? r.report_id ?? "");
                      const isSelected = rowId === selectedRawId;
                      const locked = role === "analyst" || approvingId === rowId;
                      return (
                        <tr
                          key={rowId}
                          onClick={() => setSelectedReportKey(rowId)}
                          className={`cursor-pointer transition-colors ${isSelected ? "bg-inset" : "hover:bg-inset"}`}
                        >
                          <td className={`border-l-[3px] whitespace-nowrap ${isSelected ? "border-l-brand-ink" : "border-l-transparent"}`}>
                            <button
                              type="button"
                              aria-current={isSelected ? "true" : undefined}
                              className="cursor-pointer font-semibold"
                            >
                              {formatReportCode(r)}
                            </button>
                          </td>
                          <td className="min-w-56">{humanizeBackendText(r.title || r.scope || "Toàn bộ dữ liệu hợp lệ")}</td>
                          <td>
                            <Badge variant={r.status === "approved" ? "positive" : r.status === "superseded" || r.status === "rejected" ? "neutral" : "mixed"}>
                              {label(STATUS_LABEL, r.status)}
                            </Badge>
                          </td>
                          <td data-label="Cập nhật" className="whitespace-nowrap tabular-nums text-soft">{formatDateTimeVn(r.updated_at || r.created_at)}</td>
                          <td className="space-x-1.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            {r.status === "draft" && role !== "analyst" && (
                              <Button size="sm" disabled={locked} onClick={() => handleTransitionReport(rowId, "under_review")}>
                                Gửi duyệt
                              </Button>
                            )}
                            {r.status === "under_review" && role !== "analyst" && (
                              <>
                                <Button variant="primary" size="sm" disabled={locked} onClick={() => handleTransitionReport(rowId, "approved")}>
                                  {approvingId === rowId && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                  {VI_WORKSPACE.reports.approveBtn}
                                </Button>
                                <Button size="sm" disabled={locked} onClick={() => handleTransitionReport(rowId, "rejected")}>
                                  Từ chối
                                </Button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selectedReport && (
            <section className="ui-card" aria-label="Chi tiết báo cáo">
              <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div>
                  <h2 className="ui-title">Báo cáo {formatReportCode(selectedReport)}</h2>
                  <p className="mt-0.5 text-[13px] text-soft">Phụ trách: {selectedReport.named_owner || "Chưa gán"}</p>
                </div>
                {(role !== "analyst" || selectedReport.status === "approved") && (
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { fmt: "pdf", label: "Tải PDF", ext: "pdf" },
                        { fmt: "csv", label: "CSV", ext: "csv" },
                        { fmt: "markdown", label: "Markdown", ext: "md" },
                        { fmt: "json", label: "JSON", ext: "json" },
                      ] as const
                    ).map((ex) => (
                      <Button
                        key={ex.fmt}
                        size="sm"
                        onClick={() =>
                          downloadAuthorizedFile(
                            `/api/reports/export?format=${ex.fmt}&report_id=${encodeURIComponent(selectedRawId)}`,
                            role,
                            `songnhat_${formatReportCode(selectedReport)}.${ex.ext}`
                          ).catch((e) => onToast(e.message))
                        }
                      >
                        {ex.fmt === "pdf" && <Download className="h-3.5 w-3.5" />} {ex.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line px-5 py-4 sm:grid-cols-4">
                {[
                  { label: "Phản hồi", val: activeUnits.item_count },
                  { label: "Vụ việc", val: activeUnits.known_case_count },
                  { label: "Khách hàng", val: activeUnits.known_customer_count },
                  { label: "Phản ánh ưu tiên", val: activeUnits.priority_flagged_items },
                ].map((m) => (
                  <div key={m.label}>
                    <dt className="text-[13px] text-soft">{m.label}</dt>
                    <dd className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">{formatNumberVi(Number(m.val || 0))}</dd>
                  </div>
                ))}
              </dl>

              <div className="border-t border-line">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-2">
                  <h3 className="ui-title">Nhận định ({formatNumberVi(filteredClaims.length)})</h3>
                  <div className="relative max-sm:w-full">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-soft" />
                    <input
                      aria-label="Tìm nhận định trong báo cáo"
                      value={claimQuery}
                      onChange={(e) => setClaimQuery(e.target.value)}
                      placeholder="Tìm nhận định"
                      className="ui-field w-full pl-9 sm:w-56"
                    />
                  </div>
                </div>
                {filteredClaims.length === 0 ? (
                  <p className="px-5 pt-2 pb-6 text-[13px] text-soft">
                    {claimQuery.trim() ? "Không có nhận định nào khớp từ khóa." : "Báo cáo này chưa có nhận định nào."}
                  </p>
                ) : (
                  <ul className="divide-y divide-line px-5 pb-2">
                    {filteredClaims.map((c) => (
                      <li key={c.claim_id} className="space-y-2.5 py-4 text-[13px]">
                        <p className="text-sm leading-relaxed text-ink">
                          {humanizeBackendText(c.statement)} <span className="text-xs whitespace-nowrap text-soft">{c.claim_id}</span>
                        </p>
                        <ClaimEvidence title="Bằng chứng" spans={c.evidence} onInspect={onInspectRecord} />
                        <ClaimEvidence title="Ý kiến ngược lại" spans={c.counter} onInspect={onInspectRecord} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {tab === "actions" && (
        <>
          {formOpen && (
            <section className="ui-card p-5" aria-label="Thêm hành động">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    id: "act-proposal",
                    label: "Việc cần làm",
                    wide: true,
                    el: <input id="act-proposal" value={actProposal} onChange={(e) => setActProposal(e.target.value)} placeholder="Ví dụ: Rà soát quy trình phản hồi trong 24 giờ" className="ui-field w-full" />,
                  },
                  {
                    id: "act-theme",
                    label: "Chủ đề",
                    el: (
                      <select id="act-theme" value={actTheme} onChange={(e) => setActTheme(e.target.value)} className="ui-field w-full">
                        {Object.entries(THEME_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ),
                  },
                  {
                    id: "act-owner",
                    label: "Người phụ trách",
                    el: <input id="act-owner" value={actOwner} onChange={(e) => setActOwner(e.target.value)} placeholder="Ví dụ: Tổ trưởng CSKH" className="ui-field w-full" />,
                  },
                  {
                    id: "act-review",
                    label: "Hạn xử lý",
                    el: <input id="act-review" type="date" value={actReviewDate} onChange={(e) => setActReviewDate(e.target.value)} className="ui-field w-full" />,
                  },
                  {
                    id: "act-ev",
                    label: "Mã phản hồi liên quan",
                    el: <input id="act-ev" value={actEvId} onChange={(e) => setActEvId(e.target.value)} placeholder="Ví dụ: REC_SC_00003" className="ui-field w-full" />,
                  },
                ].map((f) => (
                  <div key={f.id} className={f.wide ? "sm:col-span-2" : ""}>
                    <label htmlFor={f.id} className="mb-1.5 block text-[13px] font-medium text-ink">
                      {f.label}
                    </label>
                    {f.el}
                  </div>
                ))}
                <div className="flex items-end">
                  <Button variant="primary" disabled={isReadOnly || addingAction} onClick={handleAddAction} className="max-sm:w-full">
                    {addingAction && <Loader2 className="h-4 w-4 animate-spin" />} Lưu
                  </Button>
                </div>
              </div>
            </section>
          )}

          <section className="ui-card overflow-hidden" aria-label={VI_WORKSPACE.reports.actionsTitle}>
            <div className="flex flex-wrap items-center gap-3 p-4">
              <select
                aria-label="Lọc trạng thái hành động"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value as any)}
                className="ui-field max-sm:w-full"
              >
                <option value="all">Tất cả hành động</option>
                <option value="overdue">Quá hạn ({overdueActionCount})</option>
                <option value="proposed">Đề xuất mới</option>
                <option value="accepted">Đã tiếp nhận</option>
                <option value="deferred">Tạm hoãn</option>
                <option value="rejected">Đã từ chối</option>
                <option value="implemented">Đã triển khai</option>
                <option value="outcome_reviewed">Đã đánh giá kết quả</option>
              </select>
              {overdueActionCount > 0 && actionFilter !== "overdue" && (
                <button
                  type="button"
                  onClick={() => setActionFilter("overdue")}
                  className="min-h-9 cursor-pointer text-[13px] font-medium text-danger-ink hover:underline"
                >
                  {formatNumberVi(overdueActionCount)} hành động quá hạn
                </button>
              )}
            </div>
            {filteredActions.length === 0 ? (
              <EmptyWaveState title={VI_WORKSPACE.reports.emptyActions} />
            ) : (
              <div className="scroll-thin overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng hành động, cuộn ngang để xem thêm">
                <table className="ui-table ui-table-stack">
                  <thead>
                    <tr>
                      <th>Việc cần làm</th>
                      <th>Phụ trách</th>
                      <th>Hạn xử lý</th>
                      <th>Trạng thái</th>
                      <th aria-label="Cập nhật" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActions.map((a) => {
                      const aid = String(a.action_id ?? a.id);
                      const st = actionStatusVi(a.status);
                      const busy = isReadOnly || updatingActionId === aid;
                      const daysLeft = reviewDaysLeft(a, today);
                      const overdue = daysLeft !== null && daysLeft < 0;
                      const dueSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS;
                      // Only the steps that are possible from the current status are offered.
                      const steps: { decision: ActionDecision; text: string; main?: boolean }[] =
                        a.status === "proposed" || a.status === "deferred"
                          ? [
                              { decision: "accepted", text: "Tiếp nhận", main: true },
                              { decision: "deferred", text: "Hoãn" },
                              { decision: "rejected", text: "Từ chối" },
                            ]
                          : a.status === "accepted"
                            ? [{ decision: "implemented", text: "Đã triển khai", main: true }]
                            : a.status === "implemented"
                              ? [{ decision: "outcome_reviewed", text: "Đánh giá kết quả", main: true }]
                              : [];
                      return (
                        <tr key={aid} className="align-top">
                          <td className="min-w-64">
                            <div className="font-medium">{a.title || a.proposal}</div>
                            <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-soft">
                              <span>{aid}</span>
                              {a.evidence_ref && onInspectRecord && /\d/.test(a.evidence_ref) && !/^(BC|RPT|CLM|GRP|ACT)[_-]/i.test(a.evidence_ref) && (
                                <button
                                  type="button"
                                  onClick={() => onInspectRecord(a.evidence_ref)}
                                  className="cursor-pointer font-medium text-brand-ink hover:underline"
                                >
                                  Xem phản hồi {a.evidence_ref}
                                </button>
                              )}
                            </div>
                          </td>
                          <td data-label="Phụ trách">{a.owner}</td>
                          <td data-label="Hạn xử lý" className="whitespace-nowrap tabular-nums">
                            {formatReviewDate(a.review_date)}
                            {overdue && <div className="text-xs font-medium text-danger-ink">Quá hạn {formatNumberVi(-daysLeft!)} ngày</div>}
                            {dueSoon && (
                              <div className="text-xs text-amber-800 dark:text-amber-300">
                                {daysLeft === 0 ? "Đến hạn hôm nay" : `Còn ${daysLeft} ngày`}
                              </div>
                            )}
                          </td>
                          <td>
                            <Badge variant={st.variant}>{st.label}</Badge>
                            {a.decision_reason && <div className="mt-1 max-w-64 text-xs text-soft">Lý do: {a.decision_reason}</div>}
                          </td>
                          <td className="space-x-1.5 text-right whitespace-nowrap">
                            {steps.map((x) => (
                              <Button key={x.decision} size="sm" variant={x.main ? "ok" : "default"} disabled={busy} onClick={() => handleUpdateAction(a, x.decision)}>
                                {x.text}
                              </Button>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <ActionDecisionDialog
        target={decisionTarget}
        busy={Boolean(decisionTarget && updatingActionId === decisionTarget.actionId)}
        serverError={decisionError}
        onCancel={() => {
          setDecisionTarget(null);
          setDecisionError("");
        }}
        onConfirm={confirmDecision}
      />
    </motion.div>
  );
}
