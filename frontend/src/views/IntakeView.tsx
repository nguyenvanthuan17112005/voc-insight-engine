import React, { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileWarning,
  Info,
  Link2,
  Loader2,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest, quarantineReasonVi } from "@/lib/api";
import { formatSourceLabel, SOURCE_NAME_LABEL, label as mapLabel } from "@/lib/labels";
import { formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface IntakeViewProps {
  role: RoleType;
  data: any;
  onToast: (msg: string) => void;
  onRefresh?: () => Promise<void> | void;
}

const MAX_BUNDLE_FILES = 20;
const MAX_BUNDLE_BYTES = 10 * 1024 * 1024;

function formatBytesVi(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(0.1, bytes / 1024).toFixed(1)} KB`;
}

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

const saasBtn =
  "rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none";

const pillBadge =
  "rounded-full px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal";

const SCHEMA_GUIDES: Record<string, { label: string; columns: string }> = {
  service_case_feedback: {
    label: mapLabel(SOURCE_NAME_LABEL, "service_case_feedback"),
    columns: "record_id, case_id, customer_id, channel, site, product_id, event_time, text",
  },
  curated_correspondence: {
    label: mapLabel(SOURCE_NAME_LABEL, "curated_correspondence"),
    columns: "record_id, case_id, customer_id, channel, site, product_id, event_time, text",
  },
  survey_response: {
    label: mapLabel(SOURCE_NAME_LABEL, "survey_response"),
    columns: "record_id, customer_id, channel, site, product_id, event_time, nps_score, text",
  },
};

export function IntakeView({ role, data, onToast, onRefresh }: IntakeViewProps) {
  const [schema, setSchema] = useState("service_case_feedback");
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState<"validate" | "ingest" | null>(null);
  const [lastResult, setLastResult] = useState<any>(null);
  const [lastError, setLastError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Khu nhập nhiều tệp CSV
  const [bundleFiles, setBundleFiles] = useState<File[]>([]);
  const [bundleDragActive, setBundleDragActive] = useState(false);
  const [bundleSubmitting, setBundleSubmitting] = useState(false);
  const [bundleResult, setBundleResult] = useState<any>(null);
  const [bundleError, setBundleError] = useState("");
  const bundleInputRef = useRef<HTMLInputElement | null>(null);

  // Khu đồng bộ Google Sheet
  const [sheetUrl, setSheetUrl] = useState("");
  const [sheetScale, setSheetScale] = useState("0-10");
  const [sheetSubmitting, setSheetSubmitting] = useState(false);
  const [sheetResult, setSheetResult] = useState<any>(null);
  const [sheetError, setSheetError] = useState("");
  const [sheetBlockedByPolicy, setSheetBlockedByPolicy] = useState(false);

  const canManageIntake = role === "reviewer" || role === "administrator";
  const isReadOnly = !canManageIntake;
  const sheetDisabledOnServer = data?.google_sheet_sync_enabled === false || sheetBlockedByPolicy;
  const reconciliation: any[] = data?.coverage?.reconciliation || [];
  const quarantineRows: any[] = data?.quarantine_rows || [];
  const quarantineCount = Number(data?.quarantine_count ?? quarantineRows.length ?? 0);

  const totalExpected = reconciliation.reduce((acc, r) => acc + Number(r.rows_expected || 0), 0);
  const totalAccepted = reconciliation.reduce((acc, r) => acc + Number(r.rows_accepted || 0), 0);

  const runAction = async (mode: "validate" | "ingest", endpoint: string, okMsg: string) => {
    if (isReadOnly) {
      onToast("Vai trò hiện tại không có quyền kiểm định hoặc nạp dữ liệu.");
      return;
    }
    if (!file) {
      onToast("Vui lòng chọn tệp CSV trước khi thực hiện.");
      return;
    }
    setSubmitting(mode);
    setLastError("");
    try {
      // The backend reads JSON bodies only, so send the file's text rather than multipart form data.
      const csvText = await file.text();
      const res = await apiRequest(endpoint, role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schema_name: schema, csv_text: csvText, filename: file.name }),
      });
      setLastResult({ ...res, report: res?.report ?? res?.manifest });
      if (mode === "ingest") {
        await onRefresh?.();
      }
      onToast(okMsg);
    } catch (e: any) {
      const msg = e?.message || "Không thể xử lý tệp CSV";
      setLastError(msg);
      onToast(`Lỗi: ${msg}`);
    } finally {
      setSubmitting(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped && dropped.name.toLowerCase().endsWith(".csv")) {
      setFile(dropped);
    } else if (dropped) {
      onToast("Vui lòng chọn tệp đúng định dạng .csv.");
    }
  };

  const addBundleFiles = (incoming: FileList | File[] | null) => {
    if (!incoming || incoming.length === 0) return;
    setBundleError("");
    const arr = Array.from(incoming);
    const invalid = arr.filter((f) => !f.name.toLowerCase().endsWith(".csv"));
    if (invalid.length > 0) {
      setBundleError(`Chỉ chấp nhận tệp .csv (tệp không hợp lệ: ${invalid.map((f) => f.name).join(", ")}).`);
      return;
    }
    const merged = [...bundleFiles];
    for (const f of arr) {
      if (!merged.some((x) => x.name === f.name && x.size === f.size)) {
        merged.push(f);
      }
    }
    if (merged.length > MAX_BUNDLE_FILES) {
      setBundleError(`Chỉ được chọn tối đa ${MAX_BUNDLE_FILES} tệp CSV mỗi lần (hiện có ${merged.length} tệp).`);
      return;
    }
    const totalBytes = merged.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > MAX_BUNDLE_BYTES) {
      setBundleError(
        `Tổng dung lượng vượt quá giới hạn 10 MB (${formatBytesVi(totalBytes)}). Vui lòng bỏ bớt tệp.`,
      );
      return;
    }
    setBundleFiles(merged);
  };

  const removeBundleFile = (index: number) => {
    setBundleError("");
    setBundleFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const runBundleUpload = async () => {
    if (!canManageIntake) return;
    if (bundleFiles.length === 0) {
      setBundleError("Vui lòng chọn ít nhất 1 tệp CSV.");
      return;
    }
    const totalBytes = bundleFiles.reduce((sum, f) => sum + f.size, 0);
    if (bundleFiles.length > MAX_BUNDLE_FILES || totalBytes > MAX_BUNDLE_BYTES) {
      setBundleError("Số lượng hoặc tổng dung lượng tệp vượt quá giới hạn (tối đa 20 tệp, 10 MB).");
      return;
    }
    setBundleSubmitting(true);
    setBundleError("");
    setBundleResult(null);
    try {
      const filesPayload = await Promise.all(
        bundleFiles.map(async (f) => ({
          filename: f.name,
          schema: "auto",
          csv_text: await f.text(),
        })),
      );
      const res = await apiRequest("/api/intake/csv-bundle", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: filesPayload }),
      });
      setBundleResult(res);
      setBundleFiles([]);
      await onRefresh?.();
      onToast(`Đã nhập thành công ${res?.uploaded ?? filesPayload.length} tệp CSV.`);
    } catch (e: any) {
      const msg = e?.message || "Không thể nhập lô tệp CSV.";
      setBundleError(`Lô tệp bị từ chối (không có dữ liệu nào được ghi): ${msg}`);
      onToast(`Lỗi: ${msg}`);
    } finally {
      setBundleSubmitting(false);
    }
  };

  const runGoogleSheetSync = async () => {
    if (!canManageIntake || sheetDisabledOnServer) return;
    if (!sheetUrl.trim()) {
      setSheetError("Vui lòng dán đường dẫn Google Sheet.");
      return;
    }
    setSheetSubmitting(true);
    setSheetError("");
    setSheetResult(null);
    try {
      const res = await apiRequest("/api/intake/google-sheet", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheet_url: sheetUrl.trim(), rating_scale: sheetScale }),
      });
      setSheetResult(res);
      await onRefresh?.();
      onToast("Đồng bộ Google Sheet thành công.");
    } catch (e: any) {
      const msg = String(e?.message || "Không thể đồng bộ Google Sheet.");
      if (msg.includes("đang tắt") || msg.includes("chính sách cục bộ") || msg.includes("VOC_ALLOW_EXTERNAL_CALLS")) {
        setSheetBlockedByPolicy(true);
      }
      setSheetError(msg);
      onToast(`Lỗi: ${msg}`);
    } finally {
      setSheetSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className={`${cardShell} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
              Tổng dòng dự kiến
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
              <FileSpreadsheet className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-zinc-50">
            {formatNumberVi(totalExpected)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Lô hiện tại: {data?.coverage?.batch_id || "Dữ liệu trực tuyến"}
          </div>
        </div>

        <div className={`${cardShell} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
              Bản ghi hợp lệ
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatNumberVi(totalAccepted)}
          </div>
          <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
            {totalExpected > 0
              ? `Đạt ${((totalAccepted / totalExpected) * 100).toFixed(1)}% tổng dòng`
              : "Sẵn sàng tiếp nhận"}
          </div>
        </div>

        <div className={`${cardShell} border-rose-200/80 p-4 dark:border-rose-500/30`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
              Bản ghi cách ly lỗi
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <FileWarning className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-400">
            {formatNumberVi(quarantineCount)}
          </div>
          <div className="mt-1 text-xs text-rose-700 dark:text-rose-400">
            Giữ nguyên văn bản lỗi để kiểm tra
          </div>
        </div>
      </div>

      {/* Main 2-Column Grid: CSV Import + Reconciliation */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* CSV Validator & Ingest */}
        <section className={`${cardShell} lg:col-span-7`}>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              Kiểm định &amp; Nhập lô dữ liệu CSV
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Chọn đúng nguồn dữ liệu, kiểm tra cấu trúc cột trước khi đưa vào quy trình phân tích.
            </p>
          </div>

          <div className="space-y-4 p-5">
            {isReadOnly && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Vai trò hiện tại ở chế độ chỉ đọc. Chuyển sang Quản trị viên hoặc Chuyên viên kiểm duyệt để nhập liệu.</span>
              </div>
            )}

            <div>
              <label
                htmlFor="intake-schema-select"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Loại nguồn dữ liệu
              </label>
              <select
                id="intake-schema-select"
                value={schema}
                onChange={(e) => setSchema(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400 dark:focus:bg-zinc-900"
              >
                {Object.entries(SCHEMA_GUIDES).map(([val, info]) => (
                  <option key={val} value={val}>
                    {info.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Format guide */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
              <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-200">
                <Info className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Hướng dẫn định dạng CSV
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-zinc-400">
                <li>Mã hóa UTF-8, dòng đầu tiên chứa tiêu đề cột chuẩn:</li>
                <li className="font-mono text-xs text-slate-700 dark:text-zinc-300">
                  {SCHEMA_GUIDES[schema]?.columns}
                </li>
                <li>Các dòng thiếu mã hoặc vượt ngưỡng độ dài sẽ được chuyển vào hàng đợi cách ly, không tự động cắt cụt.</li>
              </ul>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition ${
                dragActive
                  ? "border-emerald-500 bg-emerald-50/60 dark:border-emerald-400 dark:bg-emerald-500/10"
                  : "border-slate-200 bg-slate-50/40 hover:border-emerald-500/50 hover:bg-emerald-50/20 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-emerald-500/40"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <UploadCloud className="mb-2 h-7 w-7 text-emerald-600 dark:text-emerald-400" />
              {file ? (
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">{file.name}</span>{" "}
                  <span className="text-slate-500 dark:text-zinc-400">
                    ({(file.size / 1024).toFixed(1)} KB)
                  </span>
                  <div className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                    Nhấp để đổi tệp CSV khác
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-600 dark:text-zinc-400">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">Chọn tệp CSV</span> hoặc
                  kéo thả vào đây
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                size="sm"
                disabled={isReadOnly || submitting !== null}
                onClick={() => runAction("validate", "/api/intake/validate", "Kiểm định cấu trúc CSV hoàn tất.")}
                className={saasBtn}
              >
                {submitting === "validate" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitting === "validate" ? "Đang kiểm định..." : "Kiểm định CSV"}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={isReadOnly || submitting !== null}
                onClick={() =>
                  runAction("ingest", "/api/intake/ingest", "Đã nạp lô dữ liệu qua quy trình xử lý 5 lớp.")
                }
                className={`${saasBtn} border-emerald-600 bg-emerald-700 font-semibold text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400`}
              >
                {submitting === "ingest" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitting === "ingest" ? "Đang nạp dữ liệu..." : "Nạp & Xử lý dữ liệu"}
              </Button>
            </div>

            {lastError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{lastError}</span>
              </div>
            )}

            {lastResult && (
              <div className="space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 text-xs dark:border-emerald-500/30 dark:bg-emerald-950/20">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Kết quả kiểm định &amp; xử lý
                  </span>
                  <span className="text-xs text-slate-500 dark:text-zinc-400">
                    {formatSourceLabel(lastResult.report?.schema || lastResult.schema || schema)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg bg-white p-2.5 dark:bg-[#181B22]">
                    <div className="text-xs text-slate-500 dark:text-zinc-400">Đã nhận</div>
                    <div className="mt-0.5 text-base font-semibold tabular-nums text-slate-900 dark:text-zinc-100">
                      {formatNumberVi(lastResult.report?.received ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 dark:bg-[#181B22]">
                    <div className="text-xs text-slate-500 dark:text-zinc-400">Hợp lệ</div>
                    <div className="mt-0.5 text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatNumberVi(lastResult.report?.accepted ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 dark:bg-[#181B22]">
                    <div className="text-xs text-slate-500 dark:text-zinc-400">Trùng lặp</div>
                    <div className="mt-0.5 text-base font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      {formatNumberVi(lastResult.report?.duplicate_retries ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 dark:bg-[#181B22]">
                    <div className="text-xs text-slate-500 dark:text-zinc-400">Cách ly lỗi</div>
                    <div className="mt-0.5 text-base font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                      {formatNumberVi(lastResult.report?.quarantined ?? 0)}
                    </div>
                  </div>
                </div>
                {lastResult.report?.reasons && Object.keys(lastResult.report.reasons).length > 0 && (
                  <div className="rounded-lg bg-white/90 p-2.5 text-xs text-slate-600 dark:bg-[#181B22] dark:text-zinc-300">
                    <span className="font-semibold">Lý do cách ly: </span>
                    {Object.entries(lastResult.report.reasons)
                      .map(([k, v]) => `${k} (${v})`)
                      .join(", ")}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Batch Reconciliation Table */}
        <section className={`${cardShell} lg:col-span-5`}>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              Đối soát lô dữ liệu nhập
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Thống kê số dòng dự kiến, hợp lệ và cách ly theo từng tệp nguồn.
            </p>
          </div>
          <div className="overflow-x-auto p-4" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
            {reconciliation.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Chưa có dữ liệu đối soát cho lô hiện tại.
              </div>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left text-xs font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                    <th className="p-2.5">{VI_WORKSPACE.intake.colSource}</th>
                    <th className="p-2.5 text-right">{VI_WORKSPACE.intake.colExpected}</th>
                    <th className="p-2.5 text-right">{VI_WORKSPACE.intake.colAccepted}</th>
                    <th className="p-2.5 text-right">{VI_WORKSPACE.intake.colQuarantined}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {reconciliation.map((r: any) => (
                    <tr key={r.source_file}>
                      <td className="p-2.5 font-medium text-slate-800 dark:text-zinc-200">
                        {formatSourceLabel(r.source_file)}
                      </td>
                      <td className="p-2.5 text-right tabular-nums text-slate-600 dark:text-zinc-300">
                        {formatNumberVi(Number(r.rows_expected || 0))}
                      </td>
                      <td className="p-2.5 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatNumberVi(Number(r.rows_accepted || 0))}
                      </td>
                      <td className="p-2.5 text-right font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {formatNumberVi(Number(r.rows_quarantined || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {/* Quarantine Queue */}
      <section className={cardShell}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              Hàng đợi dữ liệu cách ly lỗi ({formatNumberVi(quarantineCount)} dòng)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Các bản ghi không đạt điều kiện schema hoặc vượt ngưỡng ký tự được lưu lại để đối chiếu.
            </p>
          </div>
        </div>

        {quarantineRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
            {VI_WORKSPACE.intake.emptyQuarantine}
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left text-xs font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                    <th className="px-4 py-3">{VI_WORKSPACE.intake.colSource}</th>
                    <th className="px-4 py-3">{VI_WORKSPACE.intake.colRecordId}</th>
                    <th className="px-4 py-3">{VI_WORKSPACE.intake.colReason}</th>
                    <th className="px-4 py-3">{VI_WORKSPACE.intake.colRawPreview}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {quarantineRows.map((q: any, idx: number) => (
                    <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-zinc-900/40">
                      <td className="px-4 py-3 text-slate-700 dark:text-zinc-300">
                        {formatSourceLabel(q._source_file) || "—"}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-zinc-100">
                        {q.record_id || "Thiếu mã"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant="negative"
                          className={pillBadge}
                          title={q.quarantine_reason || q.reason || ""}
                        >
                          {quarantineReasonVi(q.quarantine_reason || q.reason)}
                        </Badge>
                      </td>
                      <td className="max-w-md px-4 py-3 text-slate-600 dark:text-zinc-300">
                        {String(q.text || "").slice(0, 140)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 md:hidden dark:divide-zinc-800/80">
              {quarantineRows.map((q: any, idx: number) => (
                <div key={idx} className="space-y-1.5 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      {q.record_id || "Thiếu mã"}
                    </span>
                    <Badge
                      variant="negative"
                      className={pillBadge}
                      title={q.quarantine_reason || q.reason || ""}
                    >
                      {quarantineReasonVi(q.quarantine_reason || q.reason)}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {formatSourceLabel(q._source_file) || "—"}
                  </div>
                  <p className="text-slate-600 dark:text-zinc-300">{String(q.text || "").slice(0, 140)}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {canManageIntake && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Khu 1: Nhập nhiều file CSV cùng lúc */}
          <section className={`${cardShell} lg:col-span-7`}>
            <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                Nhập nhiều tệp CSV cùng lúc
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                Chọn tối đa 20 tệp (.csv), tổng dung lượng tối đa 10 MB. Hệ thống kiểm tra cột của tất cả tệp trước khi ghi.
              </p>
            </div>

            <div className="space-y-4 p-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setBundleDragActive(true);
                }}
                onDragLeave={() => setBundleDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setBundleDragActive(false);
                  addBundleFiles(e.dataTransfer.files);
                }}
                onClick={() => bundleInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") bundleInputRef.current?.click();
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition ${
                  bundleDragActive
                    ? "border-emerald-500 bg-emerald-50/60 dark:border-emerald-400 dark:bg-emerald-500/10"
                    : "border-slate-200 bg-slate-50/40 hover:border-emerald-500/50 hover:bg-emerald-50/20 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-emerald-500/40"
                }`}
              >
                <input
                  ref={bundleInputRef}
                  type="file"
                  accept=".csv"
                  multiple
                  onChange={(e) => {
                    addBundleFiles(e.target.files);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                <UploadCloud className="mb-2 h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                <div className="text-xs text-slate-600 dark:text-zinc-400">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Chọn nhiều tệp CSV
                  </span>{" "}
                  hoặc kéo thả vào đây
                </div>
              </div>

              {bundleFiles.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200">
                    <span>
                      Đã chọn {bundleFiles.length}/{MAX_BUNDLE_FILES} tệp (
                      {formatBytesVi(bundleFiles.reduce((s, f) => s + f.size, 0))} / 10 MB)
                    </span>
                    <button
                      type="button"
                      onClick={() => setBundleFiles([])}
                      className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                    >
                      Bỏ hết
                    </button>
                  </div>
                  <ul className="divide-y divide-slate-200/70 dark:divide-zinc-800">
                    {bundleFiles.map((f, idx) => (
                      <li
                        key={`${f.name}-${f.size}`}
                        className="flex items-center justify-between gap-2 py-1.5 text-xs"
                      >
                        <span className="truncate font-medium text-slate-800 dark:text-zinc-100">{f.name}</span>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-slate-500 tabular-nums dark:text-zinc-400">
                            {formatBytesVi(f.size)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Bỏ tệp ${f.name}`}
                            onClick={() => removeBundleFile(idx)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={bundleSubmitting || bundleFiles.length === 0}
                  onClick={runBundleUpload}
                  className={`${saasBtn} border-emerald-600 bg-emerald-700 font-semibold text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400`}
                >
                  {bundleSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {bundleSubmitting ? "Đang nhập các tệp..." : "Nhập các file đã chọn"}
                </Button>
              </div>

              {bundleError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bundleError}</span>
                </div>
              )}

              {bundleResult && (
                <div className="space-y-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 text-xs dark:border-emerald-500/30 dark:bg-emerald-950/20">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                    <span>
                      Đã nhập {bundleResult.uploaded ?? 0} tệp · Hợp lệ:{" "}
                      {formatNumberVi(bundleResult.summary?.accepted ?? 0)} · Cách ly:{" "}
                      {formatNumberVi(bundleResult.summary?.quarantined ?? 0)}
                    </span>
                  </div>
                  <div className="divide-y divide-emerald-200/60 dark:divide-emerald-800/40">
                    {(bundleResult.results || []).map((item: any, idx: number) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-zinc-100">
                            {item.filename}
                          </span>{" "}
                          <span className="text-slate-500 dark:text-zinc-400">
                            ({formatSourceLabel(item.schema)})
                          </span>
                        </div>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Nhập: {formatNumberVi(item.manifest?.accepted ?? 0)}
                          </span>
                          <span className="text-rose-700 dark:text-rose-400">
                            Lỗi: {formatNumberVi(item.manifest?.quarantined ?? 0)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Khu 2: Đồng bộ Google Sheet */}
          <section className={`${cardShell} lg:col-span-5`}>
            <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                Đồng bộ Google Sheet
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                Máy chủ tải dữ liệu CSV từ Google Sheet công khai (trình duyệt không gọi thẳng Google).
              </p>
            </div>

            <div className="space-y-4 p-5">
              {sheetDisabledOnServer && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Tính năng đồng bộ Google Sheet đang tắt trên máy chủ này</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="google-sheet-url-input"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                >
                  Đường dẫn Google Sheet
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="google-sheet-url-input"
                    type="url"
                    value={sheetUrl}
                    disabled={sheetDisabledOnServer}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/80 py-2 pr-3 pl-8 text-xs text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="google-sheet-scale-select"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-zinc-300"
                >
                  Thang điểm khảo sát
                </label>
                <select
                  id="google-sheet-scale-select"
                  value={sheetScale}
                  disabled={sheetDisabledOnServer}
                  onChange={(e) => setSheetScale(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="0-10">0–10 (NPS chuẩn)</option>
                  <option value="1-5">1–5 (CSAT)</option>
                  <option value="1-10">1–10</option>
                </select>
              </div>

              <Button
                variant="primary"
                size="sm"
                disabled={sheetDisabledOnServer || sheetSubmitting}
                onClick={runGoogleSheetSync}
                className={`${saasBtn} border-emerald-600 bg-emerald-700 font-semibold text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400`}
              >
                {sheetSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {sheetSubmitting ? "Đang đồng bộ..." : "Đồng bộ"}
              </Button>

              {sheetError && !sheetDisabledOnServer && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{sheetError}</span>
                </div>
              )}

              {sheetResult && (
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/20 dark:text-emerald-300">
                  Đã đồng bộ ({formatSourceLabel(sheetResult.schema)}):{" "}
                  <strong>{formatNumberVi(sheetResult.manifest?.accepted ?? 0)}</strong> hợp lệ,{" "}
                  <strong>{formatNumberVi(sheetResult.manifest?.quarantined ?? 0)}</strong> cách ly.
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </motion.div>
  );
}
