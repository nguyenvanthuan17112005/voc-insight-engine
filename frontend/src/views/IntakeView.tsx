import React, { useRef, useState } from "react";
import { motion } from "motion/react";
import { AlertCircle, CheckCircle2, Download, Loader2, UploadCloud, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IntakePipeline } from "@/components/IntakePipeline";
import { SimulationCard } from "@/components/SimulationCard";
import { apiRequest, formatDateTimeVn, quarantineReasonVi } from "@/lib/api";
import { formatSourceLabel, SOURCE_NAME_LABEL, label as mapLabel } from "@/lib/labels";
import { formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface IntakeViewProps {
  role: RoleType;
  data: any;
  onToast: (msg: string) => void;
  onRefresh?: () => Promise<void> | void;
  onGoReview: () => void;
}

type Tab = "import" | "errors" | "history" | "sim";

const MAX_FILES = 20;
const MAX_BYTES = 10 * 1024 * 1024;
const SOURCE_SCHEMAS = ["service_case_feedback", "curated_correspondence", "survey_response"];

/** Cột của từng nguồn do máy chủ trả về (csv_guides), không khai báo lại ở đây để khỏi lệch với bộ kiểm tra. */
interface CsvColumn {
  name: string;
  required: boolean;
  description: string;
  example: string;
}

/** Kết quả của một tệp, dùng chung cho kiểm tra thử và nhập thật. */
interface FileResult {
  name: string;
  schema?: string;
  report?: any;
  error?: string;
}

function formatBytesVi(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(0.1, bytes / 1024).toFixed(1)} KB`;
}

function downloadCsvTemplate(schema: string, columns: CsvColumn[]) {
  // BOM giúp Excel đọc đúng tiếng Việt; máy chủ tự bỏ BOM khi nhận tệp.
  const blob = new Blob(["\ufeff" + columns.map((c) => c.name).join(",") + "\r\n"], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mau_${schema}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ErrorLine({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-danger-ink">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  );
}

export function IntakeView({ role, data, onToast, onRefresh, onGoReview }: IntakeViewProps) {
  const canManage = role === "reviewer" || role === "administrator";
  const [tab, setTab] = useState<Tab>(canManage ? "import" : "errors");

  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [busy, setBusy] = useState<"" | "check" | "import" | "sheet">("");
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<{ kind: "check" | "import"; rows: FileResult[] } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [guideSchema, setGuideSchema] = useState(SOURCE_SCHEMAS[0]);

  const [sheetUrl, setSheetUrl] = useState("");
  const [sheetScale, setSheetScale] = useState("0-10");
  const [sheetError, setSheetError] = useState("");
  const sheetOff = data?.google_sheet_sync_enabled === false;

  const guides: Record<string, CsvColumn[]> = data?.csv_guides || {};
  const batches: any[] = data?.coverage?.reconciliation || [];
  const errorRows: any[] = data?.quarantine_rows || [];
  const errorCount = Number(data?.quarantine_count ?? errorRows.length);

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setError("");
    setOutcome(null);
    const picked = Array.from(incoming);
    const invalid = picked.filter((f) => !f.name.toLowerCase().endsWith(".csv"));
    if (invalid.length > 0) {
      setError(`Chỉ nhận tệp .csv. Không dùng được: ${invalid.map((f) => f.name).join(", ")}.`);
      return;
    }
    const merged = [...files];
    for (const f of picked) {
      if (!merged.some((x) => x.name === f.name && x.size === f.size)) merged.push(f);
    }
    if (merged.length > MAX_FILES) {
      setError(`Mỗi lần nhập tối đa ${MAX_FILES} tệp.`);
      return;
    }
    if (merged.reduce((sum, f) => sum + f.size, 0) > MAX_BYTES) {
      setError("Tổng dung lượng vượt quá 10 MB. Hãy chia thành nhiều lần nhập.");
      return;
    }
    setFiles(merged);
  };

  const post = (url: string, payload: unknown) =>
    apiRequest(url, role, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

  const runCheck = async () => {
    setBusy("check");
    setError("");
    setOutcome(null);
    const rows: FileResult[] = [];
    for (const f of files) {
      try {
        const res = await post("/api/intake/validate", { schema_name: "auto", csv_text: await f.text(), filename: f.name });
        rows.push({ name: f.name, schema: res.schema, report: res.report });
      } catch (e: any) {
        rows.push({ name: f.name, error: e?.message || "Không đọc được tệp." });
      }
    }
    setOutcome({ kind: "check", rows });
    setBusy("");
  };

  const runImport = async () => {
    setBusy("import");
    setError("");
    setOutcome(null);
    try {
      const payload = await Promise.all(
        files.map(async (f) => ({ filename: f.name, schema: "auto", csv_text: await f.text() })),
      );
      const res = await post("/api/intake/csv-bundle", { files: payload });
      setOutcome({
        kind: "import",
        rows: (res.results || []).map((r: any) => ({ name: r.filename, schema: r.schema, report: r.manifest })),
      });
      setFiles([]);
      onToast(`Đã nhập ${formatNumberVi(res.summary?.accepted ?? 0)} phản hồi.`);
      await onRefresh?.();
    } catch (e: any) {
      setError(`Chưa nhập được: ${e?.message || "không thể xử lý tệp."}`);
    } finally {
      setBusy("");
    }
  };

  const runSheet = async () => {
    if (!sheetUrl.trim()) {
      setSheetError("Hãy dán đường dẫn Google Sheet.");
      return;
    }
    setBusy("sheet");
    setSheetError("");
    setOutcome(null);
    try {
      const res = await post("/api/intake/google-sheet", { sheet_url: sheetUrl.trim(), rating_scale: sheetScale });
      setOutcome({ kind: "import", rows: [{ name: "Google Sheet", schema: res.schema, report: res.manifest }] });
      onToast("Đã lấy dữ liệu từ Google Sheet.");
      await onRefresh?.();
    } catch (e: any) {
      setSheetError(String(e?.message || "Không lấy được dữ liệu từ Google Sheet."));
    } finally {
      setBusy("");
    }
  };

  const tabs: { id: Tab; label: string; n?: number }[] = [
    ...(canManage ? [{ id: "import" as const, label: "Nhập tệp" }] : []),
    { id: "errors", label: "Dòng lỗi", n: errorCount },
    { id: "history", label: "Lịch sử" },
    ...(canManage ? [{ id: "sim" as const, label: "Dữ liệu giả" }] : []),
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      <div className="inline-flex rounded-lg bg-slate-200/60 p-1 max-sm:flex dark:bg-zinc-800/70">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-8 cursor-pointer whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors max-sm:min-h-10 max-sm:flex-auto max-sm:px-1.5 ${
              tab === t.id ? "bg-white text-ink shadow-2xs dark:bg-zinc-950" : "text-soft hover:text-ink"
            }`}
          >
            {t.label}
            {t.n !== undefined && <span className="ml-1 tabular-nums opacity-75">{formatNumberVi(t.n)}</span>}
          </button>
        ))}
      </div>

      {tab === "import" && (
        <div className="grid items-start gap-5 lg:grid-cols-3">
        <section className="ui-card min-w-0 lg:col-span-2">
          <div className="space-y-4 p-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (busy === "") addFiles(e.dataTransfer.files);
              }}
              onClick={() => busy === "" && inputRef.current?.click()}
              role="button"
              tabIndex={0}
              aria-label="Chọn tệp CSV"
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && busy === "") {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className={`flex cursor-pointer select-none flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 text-center transition ${
                files.length > 0 ? "py-5" : "py-12 lg:min-h-[18rem]"
              } ${dragActive ? "border-brand bg-emerald-50/60 dark:bg-emerald-500/10" : "border-field-line bg-inset hover:border-brand"}`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".csv"
                multiple
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />
              {files.length === 0 && <UploadCloud className="mb-3 h-8 w-8 text-brand-ink" />}
              <p className="text-[15px] font-semibold text-ink">
                {files.length > 0 ? "Thêm tệp khác" : "Kéo tệp CSV vào đây hoặc bấm để chọn"}
              </p>
              {files.length === 0 && (
                <p className="mt-1 text-[13px] text-soft">Hệ thống tự nhận loại dữ liệu. Tối đa {MAX_FILES} tệp, 10 MB.</p>
              )}
            </div>

            {files.length > 0 && (
              <>
                <ul className="divide-y divide-line">
                  {files.map((f, idx) => (
                    <li key={`${f.name}-${f.size}`} className="flex items-center gap-3 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{f.name}</span>
                      <span className="shrink-0 tabular-nums text-soft">{formatBytesVi(f.size)}</span>
                      <button
                        type="button"
                        aria-label={`Bỏ tệp ${f.name}`}
                        disabled={busy !== ""}
                        onClick={() => {
                          setFiles(files.filter((_, i) => i !== idx));
                          setOutcome(null);
                          setError("");
                        }}
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-soft hover:bg-inset hover:text-danger-ink max-sm:h-10 max-sm:w-10"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" disabled={busy !== ""} onClick={runImport}>
                    {busy === "import" && <Loader2 className="h-4 w-4 animate-spin" />}
                    {busy === "import" ? "Đang nhập" : `Nhập ${files.length} tệp`}
                  </Button>
                  <Button disabled={busy !== ""} onClick={runCheck}>
                    {busy === "check" && <Loader2 className="h-4 w-4 animate-spin" />}
                    {busy === "check" ? "Đang kiểm tra" : "Kiểm tra trước"}
                  </Button>
                  <span className="text-[13px] tabular-nums text-soft">{formatBytesVi(totalBytes)} / 10 MB</span>
                </div>
              </>
            )}

            {error && <ErrorLine>{error}</ErrorLine>}
            {outcome && <Outcome outcome={outcome} onShowErrors={() => setTab("errors")} />}
          </div>

          <details className="border-t border-line px-5 py-3">
            <summary className="cursor-pointer py-1 text-sm font-medium text-ink">
              Lấy từ Google Sheet{sheetOff && <span className="font-normal text-soft"> (đang tắt)</span>}
            </summary>
            {sheetOff ? (
              <p className="pb-2 pt-3 text-[13px] text-soft">Máy chủ này không cho kết nối ra Internet nên chưa dùng được.</p>
            ) : (
              <div className="space-y-3 pb-2 pt-3">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-0 flex-1 basis-64 text-[13px] text-soft">
                    Đường dẫn
                    <input
                      type="url"
                      value={sheetUrl}
                      onChange={(e) => setSheetUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="ui-field mt-1 w-full"
                    />
                  </label>
                  <label className="text-[13px] text-soft">
                    Thang điểm
                    <select value={sheetScale} onChange={(e) => setSheetScale(e.target.value)} className="ui-field mt-1 block">
                      <option value="0-10">0–10</option>
                      <option value="1-5">1–5</option>
                    </select>
                  </label>
                  <Button disabled={busy !== ""} onClick={runSheet}>
                    {busy === "sheet" && <Loader2 className="h-4 w-4 animate-spin" />} Lấy dữ liệu
                  </Button>
                </div>
                {sheetError && <ErrorLine>{sheetError}</ErrorLine>}
              </div>
            )}
          </details>
        </section>

        <div className="min-w-0 space-y-5">
          <section className="ui-card p-5">
            <h2 className="ui-title">Tệp mẫu</h2>
            <p className="mt-0.5 text-[13px] text-soft">Tải về, điền bằng Excel rồi lưu kiểu “CSV UTF-8”.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <select
                aria-label="Loại dữ liệu"
                value={guideSchema}
                onChange={(e) => setGuideSchema(e.target.value)}
                className="ui-field w-full"
              >
                {SOURCE_SCHEMAS.map((s) => (
                  <option key={s} value={s}>{mapLabel(SOURCE_NAME_LABEL, s)}</option>
                ))}
              </select>
              <Button disabled={!guides[guideSchema]?.length} onClick={() => downloadCsvTemplate(guideSchema, guides[guideSchema])}>
                <Download className="h-4 w-4" /> Tải tệp mẫu
              </Button>
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer py-1 text-[13px] font-medium text-ink">Cách điền từng cột</summary>
              <p className="mt-2 text-[13px] text-soft">
                Giữ đủ các cột. Cột có dấu <span className="font-semibold text-danger-ink">*</span> bắt buộc điền. Mỗi dòng cần có
                nội dung phản hồi{guideSchema === "survey_response" ? " hoặc điểm chấm" : ""}.
              </p>
              <dl className="scroll-thin mt-2 max-h-72 divide-y divide-line overflow-y-auto text-[13px]" tabIndex={0} aria-label="Ý nghĩa các cột">
                {(guides[guideSchema] || []).map((c) => (
                  <div key={c.name} className="py-1.5">
                    <dt className="font-mono text-ink">
                      {c.name}
                      {c.required && <span className="text-danger-ink"> *</span>}
                    </dt>
                    <dd className="text-soft [overflow-wrap:anywhere]">{c.description}. Ví dụ: {c.example}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>

          <section className="ui-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="ui-title">Nhập gần đây</h2>
              {batches.length > 0 && (
                <button type="button" onClick={() => setTab("history")} className="min-h-8 cursor-pointer text-[13px] font-medium text-brand-ink hover:underline">
                  Xem tất cả
                </button>
              )}
            </div>
            {batches.length === 0 ? (
              <p className="mt-2 text-[13px] text-soft">Chưa có lần nhập nào.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line text-[13px]">
                {batches.slice(0, 4).map((r: any, idx: number) => (
                  <li key={r.batch_id || idx} className="py-2">
                    <p className="truncate font-medium text-ink" title={formatSourceLabel(r.source_file)}>{formatSourceLabel(r.source_file)}</p>
                    <p className="tabular-nums text-soft">
                      {formatNumberVi(Number(r.rows_accepted || 0))} dòng đã nhận
                      {Number(r.rows_quarantined) > 0 && <span className="text-danger-ink">, {formatNumberVi(Number(r.rows_quarantined))} lỗi</span>}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        {data?.pipeline && (
          <div className="min-w-0 lg:col-span-3">
            <IntakePipeline
              data={data.pipeline}
              runningFiles={busy === "import" ? files.length : busy === "sheet" ? 1 : 0}
              onShowErrors={() => setTab("errors")}
              onGoReview={onGoReview}
            />
          </div>
        )}
        </div>
      )}

      {tab === "errors" && (
        <section className="ui-card">
          {errorRows.length === 0 ? (
            <p className="py-12 text-center text-sm text-soft">Không có dòng lỗi nào.</p>
          ) : (
            <>
              <p className="px-5 py-3 text-[13px] text-soft">
                Các dòng này không được tính vào số liệu. Hãy sửa trong tệp gốc rồi nhập lại.
                {errorCount > errorRows.length && ` Đang hiện ${errorRows.length} trong ${formatNumberVi(errorCount)} dòng.`}
              </p>
              <table className="ui-table hidden md:table">
                <thead>
                  <tr>
                    <th>{VI_WORKSPACE.intake.colRecordId}</th>
                    <th>Lý do</th>
                    <th>Nội dung</th>
                  </tr>
                </thead>
                <tbody>
                  {errorRows.map((q: any, idx: number) => (
                    <tr key={idx}>
                      <td className="[overflow-wrap:anywhere]">
                        <span className="font-semibold">{q.record_id || "Thiếu mã"}</span>
                        <span className="block text-soft">{formatSourceLabel(q._source_file)}</span>
                      </td>
                      <td>
                        <Badge variant="negative" title={q.quarantine_reason || ""}>{quarantineReasonVi(q.quarantine_reason)}</Badge>
                      </td>
                      <td className="max-w-md text-soft [overflow-wrap:anywhere]">{String(q.text || "").trim().slice(0, 140) || "(trống)"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="divide-y divide-line border-t border-line md:hidden">
                {errorRows.map((q: any, idx: number) => (
                  <li key={idx} className="space-y-1.5 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{q.record_id || "Thiếu mã"}</span>
                      <Badge variant="negative" title={q.quarantine_reason || ""}>{quarantineReasonVi(q.quarantine_reason)}</Badge>
                    </div>
                    <p className="text-soft [overflow-wrap:anywhere]">{String(q.text || "").trim().slice(0, 140) || "(trống)"}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === "history" && (
        <section className="ui-card">
          {batches.length === 0 ? (
            <p className="py-12 text-center text-sm text-soft">Chưa có lần nhập nào.</p>
          ) : (
            <>
              <p className="px-5 py-3 text-[13px] text-soft">{batches.length} tệp nhập gần nhất.</p>
              <ul className="divide-y divide-line border-t border-line text-sm sm:hidden">
                {batches.map((r: any, idx: number) => (
                  <li key={r.batch_id || idx} className="px-4 py-3">
                    <p className="font-medium text-ink [overflow-wrap:anywhere]">{formatSourceLabel(r.source_file)}</p>
                    <p className="mt-0.5 tabular-nums text-soft">
                      Nhận {formatNumberVi(Number(r.rows_accepted || 0))} trên {formatNumberVi(Number(r.rows_expected || 0))} dòng
                      {Number(r.rows_quarantined) > 0 && <span className="text-danger-ink">, {formatNumberVi(Number(r.rows_quarantined))} lỗi</span>}
                    </p>
                    <p className="tabular-nums text-soft">{formatDateTimeVn(r.created_at)}</p>
                  </li>
                ))}
              </ul>
              <div className="hidden sm:block">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>Tệp</th>
                      <th className="text-right">Số dòng</th>
                      <th className="text-right">Đã nhận</th>
                      <th className="text-right">Lỗi</th>
                      <th>Thời gian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batches.map((r: any, idx: number) => (
                      <tr key={r.batch_id || idx}>
                        <td className="font-medium [overflow-wrap:anywhere]">{formatSourceLabel(r.source_file)}</td>
                        <td className="text-right tabular-nums">{formatNumberVi(Number(r.rows_expected || 0))}</td>
                        <td className="text-right tabular-nums">{formatNumberVi(Number(r.rows_accepted || 0))}</td>
                        <td className={`text-right tabular-nums ${Number(r.rows_quarantined) > 0 ? "font-semibold text-danger-ink" : "text-soft"}`}>
                          {formatNumberVi(Number(r.rows_quarantined || 0))}
                        </td>
                        <td className="whitespace-nowrap tabular-nums text-soft">{formatDateTimeVn(r.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {tab === "sim" && <SimulationCard role={role} onToast={onToast} onRefresh={onRefresh} />}
    </motion.div>
  );
}

function Outcome({
  outcome,
  onShowErrors,
}: {
  outcome: { kind: "check" | "import"; rows: FileResult[] };
  onShowErrors: () => void;
}) {
  const sum = (key: string) => outcome.rows.reduce((n, r) => n + Number(r.report?.[key] || 0), 0);
  const failedFiles = outcome.rows.filter((r) => r.error).length;
  const bad = sum("quarantined");
  const dup = sum("duplicate_retries");
  const done = outcome.kind === "import";
  const Icon = failedFiles > 0 ? AlertCircle : CheckCircle2;

  return (
    <div role="status" className="rounded-xl bg-inset p-4 text-sm">
      <p className="flex items-start gap-2 font-semibold text-ink">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${failedFiles > 0 ? "text-danger-ink" : "text-brand-ink"}`} />
        <span>
          {done ? "Đã nhập" : "Dùng được"} {formatNumberVi(sum("accepted"))} trên {formatNumberVi(sum("received"))} dòng
          {dup > 0 && `, ${formatNumberVi(dup)} dòng trùng`}
          {bad > 0 && `, ${formatNumberVi(bad)} dòng lỗi`}
          {failedFiles > 0 && `, ${failedFiles} tệp không đọc được`}
          {!done && <span className="font-normal text-soft"> (chưa nhập)</span>}
        </span>
      </p>
      <ul className="mt-2 divide-y divide-line">
        {outcome.rows.map((r, idx) => {
          const reasons = Object.entries(r.report?.reasons || {});
          return (
            <li key={idx} className="py-2 [overflow-wrap:anywhere]">
              <span className="font-medium text-ink">{r.name}</span>
              {r.schema && <span className="text-soft"> · {formatSourceLabel(r.schema)}</span>}
              {r.error && <span className="block text-danger-ink">{r.error}</span>}
              {reasons.length > 0 && (
                <span className="block text-soft">
                  {reasons.map(([k, v]) => `${quarantineReasonVi(k)} (${v})`).join(", ")}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {done && bad > 0 && (
        <button type="button" onClick={onShowErrors} className="mt-1 min-h-8 cursor-pointer font-medium text-brand-ink hover:underline">
          Xem dòng lỗi
        </button>
      )}
    </div>
  );
}