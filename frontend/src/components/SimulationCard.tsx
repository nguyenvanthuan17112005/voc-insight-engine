import React, { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Shuffle, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiRequest, downloadAuthorizedFile } from "@/lib/api";
import { formatSourceLabel } from "@/lib/labels";
import { formatNumberVi } from "@/locales/vi-VN";
import type { RoleType } from "@/types/voc";

const SOURCES = [
  { schema: "service_case_feedback", field: "num_service_cases" },
  { schema: "curated_correspondence", field: "num_correspondence" },
  { schema: "survey_response", field: "num_surveys" },
] as const;

type Counts = Record<(typeof SOURCES)[number]["field"], number>;

interface Preset {
  id: string;
  name: string;
  description: string;
  config: Counts;
}

const LABEL = "mb-1.5 block text-xs font-semibold text-soft";

const newSeed = () => 100000 + Math.floor(Math.random() * 900000);

interface Props {
  role: RoleType;
  onToast: (msg: string) => void;
  onRefresh?: () => Promise<void> | void;
}

/** Tạo phản hồi giả để chạy thử, chuyển từ màn 00_SIM_ENV của nhóm. */
export function SimulationCard({ role, onToast, onRefresh }: Props) {
  const [info, setInfo] = useState<any>(null);
  const [presetId, setPresetId] = useState("standard_pilot");
  const [counts, setCounts] = useState<Counts | null>(null);
  const [seed, setSeed] = useState(newSeed);
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [aiResult, setAiResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "inject" | "ai" | "download" | "delete">("");
  const [askDelete, setAskDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest("/api/sim/presets", role);
      setInfo(res);
      setCounts((old) => old ?? pickCounts(res.presets[0].config));
    } catch (e: any) {
      setError(String(e?.message || e));
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  // Tự làm mới bản xem trước khi đổi lựa chọn, đợi người dùng gõ xong mới gửi.
  useEffect(() => {
    if (!info?.enabled || !counts) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest("/api/sim/preview", role, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preset: presetId, seed, ...counts }),
        });
        if (!stale) setPreview(res);
      } catch (e: any) {
        if (!stale) setError(String(e?.message || e));
      }
    }, 350);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [info?.enabled, role, presetId, seed, counts, aiResult]);

  if (!info) return error ? <p role="alert" className="text-sm text-danger-ink">{error}</p> : null;
  if (!counts) return null;
  if (!info.enabled && !info.simulated_records)
    return <p className="ui-card p-5 text-sm text-soft">Máy chủ này không cho tạo dữ liệu giả.</p>;

  const preset: Preset = info.presets.find((p: Preset) => p.id === presetId);
  const body = { preset: presetId, seed, ...counts };
  const total = SOURCES.reduce((sum, s) => sum + counts[s.field], 0);

  // Đổi bất kỳ lựa chọn nào thì bản xem trước cũ không còn đúng nữa.
  const change = (fn: () => void) => {
    fn();
    setPreview(null);
    setResult(null);
    setError("");
  };

  const run = async (kind: typeof busy, work: () => Promise<void>) => {
    setBusy(kind);
    setError("");
    try {
      await work();
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setBusy("");
    }
  };

  const post = (url: string, payload: unknown) =>
    apiRequest(url, role, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });

  const doInject = () =>
    run("inject", async () => {
      const res = await post("/api/sim/inject", body);
      setResult(res);
      setPreview(null);
      setSeed(newSeed());
      onToast(`Đã nhập ${formatNumberVi(res.summary.accepted)} phản hồi giả.`);
      await load();
      await onRefresh?.();
    });

  const doDownload = () =>
    run("download", async () => {
      const query = new URLSearchParams(Object.entries(body).map(([k, v]) => [k, String(v)]));
      for (const s of SOURCES.filter((x) => counts[x.field] > 0)) {
        query.set("schema", s.schema);
        await downloadAuthorizedFile(`/api/sim/download?${query}`, role, `du_lieu_gia_${seed}_${s.schema}.csv`);
      }
    });

  const doDelete = () =>
    run("delete", async () => {
      const res = await post("/api/sim/delete", { confirm: "XOA" });
      setAskDelete(false);
      setResult(null);
      onToast(`Đã xóa ${formatNumberVi(res.deleted_records)} phản hồi giả.`);
      await load();
      await onRefresh?.();
    });

  const doAi = () =>
    run("ai", async () => {
      setAiResult(await post("/api/sim/generate-bank", { style_notes: notes }));
      setPreview(null);
      await load();
    });

  return (
    <section
      data-testid="simulation-card"
      aria-labelledby="simulation-title"
      className="ui-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 id="simulation-title" className="ui-title">Tạo dữ liệu giả để chạy thử</h2>
          <p className="mt-0.5 text-[13px] text-soft">
            Đang có {formatNumberVi(info.simulated_records)} phản hồi giả, mã bắt đầu bằng SIM_.
          </p>
        </div>
        {info.simulated_records > 0 && !askDelete && (
          <Button variant="danger" disabled={busy !== ""} onClick={() => setAskDelete(true)}>
            <Trash2 className="h-4 w-4" /> Xóa dữ liệu giả
          </Button>
        )}
      </div>

      <div className="space-y-4 p-5">
        {askDelete && (
          <div role="group" aria-label="Xác nhận xóa dữ liệu giả" className="flex flex-wrap items-center gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <span className="min-w-0 flex-1 basis-64">
              Xóa hẳn {formatNumberVi(info.simulated_records)} phản hồi giả? Không khôi phục được. Phản hồi khác giữ nguyên, nhưng các báo cáo đang dùng sẽ chuyển sang “Đã thay thế” vì số liệu thay đổi.
            </span>
            <Button disabled={busy !== ""} onClick={() => setAskDelete(false)}>Hủy</Button>
            <Button variant="danger" disabled={busy !== ""} onClick={doDelete}>
              {busy === "delete" && <Loader2 className="h-4 w-4 animate-spin" />} Xóa
            </Button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}

        {info.enabled && (<div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <div>
            <label htmlFor="sim-preset" className={LABEL}>Kiểu dữ liệu</label>
            <select
              id="sim-preset"
              value={presetId}
              onChange={(e) =>
                change(() => {
                  setPresetId(e.target.value);
                  setCounts(pickCounts(info.presets.find((p: Preset) => p.id === e.target.value).config));
                })
              }
              className="ui-field w-full"
            >
              {info.presets.map((p: Preset) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <p className="mt-1.5 text-[13px] text-soft">{preset.description}</p>
          </div>
        <details>
          <summary className="cursor-pointer py-1 text-sm font-medium text-ink">
            Tùy chỉnh <span className="font-normal text-soft">({formatNumberVi(total)} phản hồi)</span>
          </summary>
        <div className="grid gap-4 pt-3 sm:grid-cols-2">
          {SOURCES.map((s) => (
            <div key={s.field}>
              <label htmlFor={`sim-${s.field}`} className={LABEL}>{formatSourceLabel(s.schema)}</label>
              <input
                id={`sim-${s.field}`}
                type="number"
                min={0}
                max={500}
                value={counts[s.field]}
                onChange={(e) =>
                  change(() => setCounts({ ...counts, [s.field]: Math.max(0, Math.min(500, Math.trunc(Number(e.target.value)) || 0)) }))
                }
                className="ui-field w-full"
              />
            </div>
          ))}
          <div>
            <label htmlFor="sim-seed" className={LABEL}>Số bộ dữ liệu</label>
            <div className="flex gap-2">
              <input
                id="sim-seed"
                type="number"
                min={1}
                max={999999999}
                value={seed}
                onChange={(e) => change(() => setSeed(Math.max(1, Math.min(999999999, Math.trunc(Number(e.target.value)) || 1))))}
                className="ui-field w-full"
              />
              <Button aria-label="Đổi số khác" title="Đổi số khác" onClick={() => change(() => setSeed(newSeed()))}>
                <Shuffle className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
        <p className="mt-2 text-[13px] text-soft">Cùng một số bộ thì ra đúng dữ liệu cũ. Số này tự đổi sau mỗi lần nhập.</p>
        </details>

        {info.ai_ready && (
          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-inset p-3">
            <div className="min-w-0 flex-1 basis-64">
              <label htmlFor="sim-ai-notes" className={LABEL}>Nhờ AI viết thêm câu mới (không bắt buộc)</label>
              <input
                id="sim-ai-notes"
                value={notes}
                maxLength={500}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ví dụ: thêm câu về giao hàng trễ"
                className="ui-field w-full"
              />
            </div>
            <Button disabled={busy !== ""} onClick={doAi}>
              {busy === "ai" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} AI viết câu
            </Button>
            {aiResult && (
              <div className="w-full text-xs text-soft">
                Đã thêm {aiResult.text_bank.added} câu, loại{" "}
                {Object.values(aiResult.text_bank.rejected as Record<string, number>).reduce((a, b) => a + b, 0)} câu hỏng.
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {aiResult.samples.slice(0, 5).map((s: any) => <li key={s.text}>{s.text}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="primary"
            disabled={busy !== "" || total === 0}
            onClick={doInject}
>
            {busy === "inject" && <Loader2 className="h-4 w-4 animate-spin" />} Tạo và nhập
          </Button>
          <Button disabled={busy !== "" || total === 0} onClick={doDownload}>
            {busy === "download" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Tải tệp CSV
          </Button>
        </div>

        {result && (
          <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            Đã gửi {result.summary.received} dòng: nhận {result.summary.accepted}, trùng {result.summary.duplicate_retries}, lỗi{" "}
            {result.summary.quarantined}.{" "}
            {result.summary.accepted === 0
              ? "Bộ dữ liệu này đã được nhập trước đó. Bấm lại để tạo bộ mới."
              : "Vài dòng trùng và lỗi được tạo cố ý để thử khâu kiểm tra."}
          </p>
        )}

        </div>
        <div className="min-w-0 space-y-3 rounded-xl bg-inset p-4 text-sm lg:min-h-[22rem]">
          <h3 className="ui-title">Xem trước</h3>
          {!preview ? (
            <p className="text-soft">{total === 0 ? "Chưa chọn phản hồi nào." : "Đang tạo mẫu…"}</p>
          ) : (<>
            <p className="text-soft">
              Sẽ gửi {preview.stats.total_rows} dòng, gồm {preview.stats.safety_injected} cảnh báo an toàn,{" "}
              {preview.stats.spam_injected} tin rác, {preview.stats.duplicate_retries_injected} dòng trùng,{" "}
              {preview.stats.quarantine_candidates} dòng lỗi và {preview.stats.invalid_rating_injected} điểm chấm sai.
            </p>
            {SOURCES.filter((s) => counts[s.field] > 0).map((s) => (
              <div key={s.schema}>
                <h4 className="text-xs font-semibold text-soft">{formatSourceLabel(s.schema)}</h4>
                <ul className="mt-1 divide-y divide-line">
                  {preview.preview[s.schema].slice(0, 3).map((row: any) => (
                    <li key={row.record_id} className="py-1.5 text-soft">{row.text}</li>
                  ))}
                </ul>
              </div>
            ))}
          </>)}
        </div>
        </div>)}
      </div>
    </section>
  );
}

function pickCounts(config: Counts): Counts {
  return {
    num_service_cases: config.num_service_cases,
    num_correspondence: config.num_correspondence,
    num_surveys: config.num_surveys,
  };
}