import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileCheck2,
  Layers,
  Loader2,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { EmptyWaveState, VoiceWaveLoader } from "@/components/loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EChartBox, type ChartSpec } from "@/components/EChartBox";
import { ActionDecisionDialog, type DecisionPayload, type DecisionTarget } from "@/components/ActionDecisionDialog";
import { apiRequest, downloadAuthorizedFile, formatDateTimeVn, sentVariant, THEME_LABELS } from "@/lib/api";
import { STATUS_LABEL, humanizeBackendText, label } from "@/lib/labels";
import { formatNumberVi, sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface ReportsViewProps {
  role: RoleType;
  reportsData: any;
  actionsList: any[];
  loading?: boolean;
  error?: string;
  onInspectRecord?: (recordId: string) => void;
  onReload: () => void;
  onToast: (msg: string) => void;
}

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

const saasBtn =
  "rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none";

const pillBadge =
  "rounded-full px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal";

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

  const activeClaims: any[] = useMemo(() => {
    const raw = selectedReport?.structured?.claims;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((cl: any, idx: number) => ({
        claim_id: cl.claim_id || `ND-${String(idx + 1).padStart(2, "0")}`,
        statement: cl.text || cl.statement || "",
        evidence_ref: cl.evidence_ref || "",
        evidence_links: cl.evidence_links || (cl.evidence_ref ? [{ record_id: cl.evidence_ref, evidence_span: cl.text || cl.statement || "" }] : []),
      }));
    }
    return bundle?.claims || [];
  }, [selectedReport, bundle]);

  const bundleNps = bundle?.survey_nps || {};

  const approvedCount = allReports.filter((r) => r.status === "approved").length;
  const draftCount = allReports.filter((r) => r.status === "draft").length;
  const underReviewCount = allReports.filter((r) => r.status === "under_review").length;
  const implementedActionsCount = actionsList.filter((a) => a.status === "implemented" || a.status === "outcome_reviewed").length;
  const openActionsCount = actionsList.filter(
    (a) => a.status !== "implemented" && a.status !== "outcome_reviewed" && a.status !== "rejected"
  ).length;

  const filteredClaims = useMemo(() => {
    const q = claimQuery.trim().toLowerCase();
    if (!q) return activeClaims;
    return activeClaims.filter(
      (c) =>
        String(c.statement || "").toLowerCase().includes(q) ||
        String(c.claim_id || "").toLowerCase().includes(q)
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

  const npsChartSpec: ChartSpec | null = bundleNps?.available
    ? {
        type: "pie",
        title: "Phân bổ khảo sát NPS",
        labels: ["Ủng hộ", "Trung lập", "Không hài lòng"],
        series: [
          {
            name: "Lượt đánh giá",
            data: [bundleNps.promoters || 0, bundleNps.passives || 0, bundleNps.detractors || 0],
          },
        ],
      }
    : null;

  const ctrlCls =
    "rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700/90 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400 dark:focus:bg-zinc-900";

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
      <div className={`${cardShell} flex flex-wrap items-center justify-between gap-3 border-rose-200 bg-rose-50/80 p-5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300`}>
        <span>Không thể tải dữ liệu báo cáo: {error}</span>
        <Button size="sm" onClick={onReload} className={saasBtn}>
          <RefreshCw className="h-3.5 w-3.5" /> Thử lại
        </Button>
      </div>
    );
  }

  const handleGenerateReport = async () => {
    if (isReadOnly || role === "analyst") return;
    setGenerating(true);
    try {
      await apiRequest("/api/reports/generate", role, { method: "POST" });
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
      onToast(`Lỗi: ${e.message}`);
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
    if (decision === "implemented") {
      const err = await sendActionUpdate(actionId, { decision });
      if (err) onToast(`Lỗi: ${err}`);
      return;
    }
    // INS 06 / INS 07: các quyết định còn lại cần lý do hoặc bằng chứng → mở hộp thoại.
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
      {/* 1. Thanh tiêu đề trang */}
      <div className={`${cardShell} flex flex-wrap items-center justify-between gap-4 p-5`}>
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-50">
            Báo cáo
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Tổng hợp số liệu xác định, nhận định kèm câu trích gốc và sổ theo dõi hành động nội bộ.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          disabled={role === "analyst" || generating}
          onClick={handleGenerateReport}
          className={`${saasBtn} border-emerald-600 bg-emerald-700 font-semibold text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950`}
        >
          {generating ? <VoiceWaveLoader size="sm" label="Đang tạo báo cáo mới" /> : <Plus className="h-3.5 w-3.5" />}
          Tạo báo cáo mới
        </Button>
      </div>

      {role === "analyst" && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>Vai trò Phân tích viên chỉ được xem, xuất báo cáo và đề xuất hành động; không thể tạo mới hoặc phê duyệt báo cáo.</span>
        </div>
      )}

      {/* 2. Sổ đăng ký báo cáo (chọn dòng để xem chi tiết) */}
      <section className={cardShell}>
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 lg:flex-row lg:items-center dark:border-zinc-800/80">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              {VI_WORKSPACE.reports.registryTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Bấm vào một dòng để xem chi tiết và xuất báo cáo. Quy trình trạng thái: Bản nháp → Đang rà soát → Phê duyệt.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Tìm mã báo cáo"
              value={reportQuery}
              onChange={(e) => setReportQuery(e.target.value)}
              placeholder="Tìm mã hoặc phạm vi..."
              className={`${ctrlCls} w-44`}
            />
            <select
              aria-label="Lọc trạng thái báo cáo"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className={ctrlCls}
            >
              <option value="all">Tất cả trạng thái (5)</option>
              <option value="draft">Bản nháp</option>
              <option value="under_review">Đang rà soát</option>
              <option value="approved">Đã phê duyệt</option>
              <option value="rejected">Từ chối</option>
              <option value="superseded">Bản thay thế</option>
            </select>
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <EmptyWaveState title={VI_WORKSPACE.reports.emptyReports} />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left text-xs font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                  <th className="px-4 py-3">{VI_WORKSPACE.reports.colReportId}</th>
                  <th className="px-4 py-3">{VI_WORKSPACE.reports.colSnapshot}</th>
                  <th className="px-4 py-3">{VI_WORKSPACE.reports.colStatus}</th>
                  <th className="px-4 py-3">{VI_WORKSPACE.reports.colOwner}</th>
                  <th className="px-4 py-3">Cập nhật</th>
                  <th className="px-4 py-3 text-right">{VI_WORKSPACE.reports.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {filteredReports.map((r: any) => {
                  const rowId = String(r.id ?? r.report_id ?? "");
                  const isSelected = selectedReport && String(selectedReport.id ?? selectedReport.report_id ?? "") === rowId;
                  const isApproved = r.status === "approved";
                  const isUnderReview = r.status === "under_review";
                  const isDraft = r.status === "draft";
                  return (
                    <tr
                      key={rowId}
                      onClick={() => setSelectedReportKey(rowId)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? "bg-emerald-50/70 dark:bg-emerald-950/25"
                          : "hover:bg-slate-50/60 dark:hover:bg-zinc-900/40"
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-zinc-100">
                        {formatReportCode(r)}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-zinc-300">
                        {humanizeBackendText(r.title || r.scope || "Toàn bộ dữ liệu hợp lệ")}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={isApproved ? "positive" : r.status === "superseded" || r.status === "rejected" ? "neutral" : "mixed"}
                          className={pillBadge}
                        >
                          {label(STATUS_LABEL, r.status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-zinc-300">{r.named_owner || "Chưa gán"}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-500 dark:text-zinc-400">
                        {formatDateTimeVn(r.updated_at || r.created_at)}
                      </td>
                      <td
                        className="space-x-1.5 px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isDraft && (
                          <Button
                            size="sm"
                            disabled={role === "analyst" || approvingId === rowId}
                            onClick={() => handleTransitionReport(rowId, "under_review")}
                            className={saasBtn}
                          >
                            Gửi duyệt
                          </Button>
                        )}
                        {isUnderReview && (
                          <>
                            <Button
                              variant="ok"
                              size="sm"
                              disabled={role === "analyst" || approvingId === rowId}
                              onClick={() => handleTransitionReport(rowId, "approved")}
                              className={saasBtn}
                            >
                              {approvingId === rowId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />}
                              {VI_WORKSPACE.reports.approveBtn}
                            </Button>
                            <Button
                              size="sm"
                              disabled={role === "analyst" || approvingId === rowId}
                              onClick={() => handleTransitionReport(rowId, "rejected")}
                              className={`${saasBtn} border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300`}
                            >
                              Từ chối
                            </Button>
                          </>
                        )}
                        {isApproved && (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Đã duyệt</span>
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

      {/* 3. Khung chi tiết báo cáo đang chọn (kèm nút xuất PDF/CSV/Markdown/JSON) */}
      <section className={cardShell}>
        {!selectedReport ? (
          <div className="space-y-3 p-6 text-center">
            <p className="text-xs text-slate-600 dark:text-zinc-300">
              Chưa có báo cáo nào được chọn hoặc tạo mới. Hãy bấm <strong>“+ Tạo báo cáo mới”</strong> để tạo bản nháp tổng hợp số liệu.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {["PDF", "CSV", "Markdown", "JSON"].map((fmt) => (
                <Button key={fmt} size="sm" disabled className={saasBtn}>
                  <Download className="h-3.5 w-3.5" /> {fmt}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5 p-5">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center dark:border-zinc-800/80">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                    Chi tiết báo cáo {formatReportCode(selectedReport)}
                  </h3>
                  <Badge
                    variant={selectedReport.status === "approved" ? "positive" : "mixed"}
                    className={pillBadge}
                  >
                    {label(STATUS_LABEL, selectedReport.status)}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400">
                  Phạm vi: <strong>{humanizeBackendText(selectedReport.title || "Toàn bộ dữ liệu hợp lệ")}</strong> · Phụ trách:{" "}
                  <strong>{selectedReport.named_owner || "Chưa gán"}</strong> · Cập nhật:{" "}
                  {formatDateTimeVn(selectedReport.updated_at || selectedReport.created_at)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { fmt: "pdf", label: "PDF", ext: "pdf" },
                    { fmt: "csv", label: "CSV", ext: "csv" },
                    { fmt: "markdown", label: "Markdown", ext: "md" },
                    { fmt: "json", label: "JSON", ext: "json" },
                  ] as const
                ).map((ex) => (
                  <Button
                    key={ex.fmt}
                    size="sm"
                    disabled={!selectedReport}
                    onClick={() =>
                      downloadAuthorizedFile(
                        `/api/reports/export?format=${ex.fmt}&report_id=${encodeURIComponent(selectedRawId)}`,
                        role,
                        `songnhat_${formatReportCode(selectedReport)}.${ex.ext}`
                      ).catch((e) => onToast(e.message))
                    }
                    className={saasBtn}
                  >
                    <Download className="h-3.5 w-3.5" /> {ex.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Số liệu chính trong báo cáo */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-zinc-300">
                  <span>Phản hồi trong báo cáo</span>
                  <MessageSquareText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                  {formatNumberVi(Number(activeUnits.item_count || 0))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-zinc-300">
                  <span>Vụ việc &amp; Khách hàng</span>
                  <Layers className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                </div>
                <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                  {formatNumberVi(Number(activeUnits.known_case_count || 0))}
                  <span className="ml-2 text-xs font-normal text-slate-500">
                    ({formatNumberVi(Number(activeUnits.known_customer_count || 0))} khách hàng)
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 dark:border-rose-900/50 dark:bg-rose-950/20">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-zinc-300">
                  <span>Phản ánh ưu tiên</span>
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                </div>
                <div className="mt-2 font-display text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-400">
                  {formatNumberVi(Number(activeUnits.priority_flagged_items || 0))}
                </div>
              </div>
            </div>

            {/* Nhận định & trích dẫn */}
            <div className="space-y-3">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                  Nhận định kèm trích dẫn gốc ({formatNumberVi(filteredClaims.length)})
                </h4>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    aria-label="Tìm nhận định trong báo cáo"
                    value={claimQuery}
                    onChange={(e) => setClaimQuery(e.target.value)}
                    placeholder="Lọc nhận định..."
                    className={`${ctrlCls} w-full pl-8 sm:w-56`}
                  />
                </div>
              </div>

              {filteredClaims.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-600 dark:border-zinc-800 dark:text-zinc-300">
                  Chưa có nhận định nào cho bộ lọc này. Thử chọn kỳ dữ liệu khác hoặc bỏ bớt bộ lọc.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-zinc-800/80 dark:border-zinc-800">
                  {filteredClaims.map((c: any) => (
                    <div key={c.claim_id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="inline-block rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {c.claim_id}
                        </span>
                        <p className="text-slate-800 dark:text-zinc-200">{humanizeBackendText(c.statement)}</p>
                      </div>
                      {onInspectRecord && c.evidence_ref && c.evidence_ref !== "aggregate" && (
                        <Button
                          size="sm"
                          onClick={() => onInspectRecord(c.evidence_ref)}
                          className={saasBtn}
                        >
                          <Eye className="h-3 w-3" /> Xem gốc
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 4. Sổ theo dõi hành động nội bộ */}
      <section className={cardShell}>
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center dark:border-zinc-800/80">
          <div>
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              <ClipboardList className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {VI_WORKSPACE.reports.actionsTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Đề xuất cải tiến nội bộ gắn bằng chứng nguồn — không ghi ngược vào hệ thống CRM.
            </p>
          </div>
          <select
            aria-label="Lọc trạng thái hành động"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as any)}
            className={ctrlCls}
          >
            <option value="all">Tất cả hành động</option>
            <option value="proposed">Đề xuất mới</option>
            <option value="overdue">Quá hạn review ({overdueActionCount})</option>
            <option value="accepted">Đã tiếp nhận</option>
            <option value="deferred">Tạm hoãn</option>
            <option value="rejected">Đã từ chối</option>
            <option value="implemented">Đã triển khai</option>
            <option value="outcome_reviewed">Đã đánh giá kết quả</option>
          </select>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-2">
              <label htmlFor="act-theme" className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-300">
                Chủ đề
              </label>
              <select
                id="act-theme"
                value={actTheme}
                onChange={(e) => setActTheme(e.target.value)}
                className={`${ctrlCls} w-full`}
              >
                {Object.entries(THEME_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="act-proposal" className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-300">
                Mô tả
              </label>
              <input
                id="act-proposal"
                value={actProposal}
                onChange={(e) => setActProposal(e.target.value)}
                placeholder="Ví dụ: Rà soát quy trình phản hồi trong 24 giờ"
                className={`${ctrlCls} w-full`}
              />
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="act-owner" className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-300">
                Người phụ trách
              </label>
              <input
                id="act-owner"
                value={actOwner}
                onChange={(e) => setActOwner(e.target.value)}
                placeholder="Ví dụ: Tổ trưởng CSKH"
                className={`${ctrlCls} w-full`}
              />
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="act-ev" className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-300">
                Mã bản ghi bằng chứng
              </label>
              <input
                id="act-ev"
                value={actEvId}
                onChange={(e) => setActEvId(e.target.value)}
                placeholder="Ví dụ: REC_SC_00003"
                className={`${ctrlCls} w-full`}
              />
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="act-review" className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-300">
                Ngày review
              </label>
              <input
                id="act-review"
                type="date"
                value={actReviewDate}
                onChange={(e) => setActReviewDate(e.target.value)}
                className={`${ctrlCls} w-full`}
              />
            </div>
            <div className="lg:col-span-1">
              <Button
                variant="primary"
                size="sm"
                disabled={isReadOnly || addingAction}
                onClick={handleAddAction}
                className={`${saasBtn} w-full border-emerald-600 bg-emerald-700 font-semibold text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950`}
              >
                {addingAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Thêm"}
              </Button>
            </div>
          </div>

          {overdueActionCount > 0 && actionFilter !== "overdue" && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  <strong>{formatNumberVi(overdueActionCount)} hành động</strong> đã quá ngày review — cần tiếp nhận, hoãn
                  tiếp (kèm ngày mới) hoặc từ chối.
                </span>
              </span>
              <button
                type="button"
                onClick={() => setActionFilter("overdue")}
                className="cursor-pointer font-semibold underline underline-offset-2 hover:no-underline"
              >
                Chỉ xem quá hạn
              </button>
            </div>
          )}

          {filteredActions.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">{VI_WORKSPACE.reports.emptyActions}</div>
          ) : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left text-xs font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                    <th className="px-4 py-3">Mã</th>
                    <th className="px-4 py-3">Đề xuất hành động</th>
                    <th className="px-4 py-3">Phụ trách</th>
                    <th className="px-4 py-3">Ngày review</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {filteredActions.map((a) => {
                    const aid = String(a.action_id ?? a.id);
                    const st = actionStatusVi(a.status);
                    const busy = updatingActionId === aid;
                    const canDecide = a.status === "proposed" || a.status === "deferred";
                    const daysLeft = reviewDaysLeft(a, today);
                    const overdue = daysLeft !== null && daysLeft < 0;
                    const dueSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS;
                    return (
                      <tr
                        key={aid}
                        className={
                          overdue
                            ? "bg-rose-50/60 hover:bg-rose-50 dark:bg-rose-950/20 dark:hover:bg-rose-950/30"
                            : "hover:bg-slate-50/60 dark:hover:bg-zinc-900/40"
                        }
                      >
                        <td
                          className={`px-4 py-3 font-semibold text-slate-900 dark:text-zinc-100 ${
                            overdue ? "border-l-2 border-rose-500" : ""
                          }`}
                        >
                          {aid}
                        </td>
                        <td className="min-w-[14rem] px-4 py-3 text-slate-700 dark:text-zinc-300">{a.title || a.proposal}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-zinc-300">{a.owner}</td>
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <div className="text-slate-600 dark:text-zinc-300">{formatReviewDate(a.review_date)}</div>
                          {overdue && (
                            <div className="mt-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                              Quá hạn {formatNumberVi(-daysLeft!)} ngày
                            </div>
                          )}
                          {dueSoon && (
                            <div className="mt-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              {daysLeft === 0 ? "Đến hạn hôm nay" : `Còn ${daysLeft} ngày`}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={st.variant} className={pillBadge}>
                            {st.label}
                          </Badge>
                          {a.decision_reason && (
                            <div className="mt-1 max-w-[16rem] text-[11px] leading-snug text-slate-500 dark:text-zinc-400">
                              Lý do: {a.decision_reason}
                            </div>
                          )}
                        </td>
                        <td className="space-x-1.5 px-4 py-3 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            disabled={isReadOnly || busy || !canDecide}
                            onClick={() => handleUpdateAction(a, "accepted")}
                            className={saasBtn}
                          >
                            Tiếp nhận
                          </Button>
                          <Button
                            size="sm"
                            disabled={isReadOnly || busy || !canDecide}
                            onClick={() => handleUpdateAction(a, "deferred")}
                            className={saasBtn}
                          >
                            Hoãn
                          </Button>
                          <Button
                            size="sm"
                            disabled={isReadOnly || busy || !canDecide}
                            onClick={() => handleUpdateAction(a, "rejected")}
                            className={saasBtn}
                          >
                            Từ chối
                          </Button>
                          <Button
                            variant="ok"
                            size="sm"
                            disabled={isReadOnly || busy || a.status !== "accepted"}
                            onClick={() => handleUpdateAction(a, "implemented")}
                            className={saasBtn}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Đã triển khai
                          </Button>
                          <Button
                            size="sm"
                            disabled={isReadOnly || busy || a.status !== "implemented"}
                            onClick={() => handleUpdateAction(a, "outcome_reviewed")}
                            className={saasBtn}
                          >
                            Đánh giá KQ
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 5. 5 ô đếm nguyên: Tình trạng báo cáo & hành động */}
      <section className={`${cardShell} p-5`}>
        <h3 className="mb-3 font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
          Tình trạng sổ báo cáo &amp; Hành động cải tiến
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "Báo cáo đã duyệt", val: approvedCount, cls: "text-emerald-700 dark:text-emerald-400" },
            { label: "Báo cáo nháp", val: draftCount, cls: "text-slate-900 dark:text-zinc-100" },
            { label: "Đang rà soát", val: underReviewCount, cls: "text-amber-700 dark:text-amber-300" },
            { label: "Hành động đã xong", val: implementedActionsCount, cls: "text-emerald-700 dark:text-emerald-400" },
            { label: "Hành động đang mở", val: openActionsCount, cls: "text-sky-700 dark:text-sky-400" },
          ].map((tile) => (
            <div
              key={tile.label}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50"
            >
              <div className="text-xs text-slate-600 dark:text-zinc-300">{tile.label}</div>
              <div className={`mt-1 font-display text-2xl font-bold tabular-nums ${tile.cls}`}>
                {formatNumberVi(tile.val)}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. NPS: gọn một dòng khi chưa có dữ liệu */}
      {npsChartSpec ? (
        <section className={`${cardShell} p-5`}>
          <h3 className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              Phân bổ điểm{" "}
              <abbr
                title="NPS – mức độ sẵn lòng giới thiệu"
                className="cursor-help underline decoration-dotted underline-offset-2"
              >
                NPS
              </abbr>{" "}
              khảo sát
            </span>
          </h3>
          <EChartBox spec={npsChartSpec} height={220} />
        </section>
      ) : (
        <div className={`${cardShell} flex items-center gap-2 px-5 py-3 text-xs text-slate-600 dark:text-zinc-300`}>
          <TrendingUp className="h-4 w-4 shrink-0 text-slate-400" />
          <span>
            Chỉ số{" "}
            <abbr
              title="NPS – mức độ sẵn lòng giới thiệu"
              className="cursor-help underline decoration-dotted underline-offset-2"
            >
              NPS
            </abbr>{" "}
            khảo sát: Chưa có dữ liệu điểm khảo sát trong lô báo cáo này.
          </span>
        </div>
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
