import React, { useCallback, useEffect, useState } from "react";
import { BrainCircuit, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest, formatDateTimeVn } from "@/lib/api";
import type { RoleType } from "@/types/voc";

interface EvalRow {
  theme_macro_f1: number;
  theme_min_f1: number;
  aspect_sentiment_e2e_macro_f1: number;
  abstentions: number;
  records: number;
}

interface LocalModelStatus {
  trained: boolean;
  enabled: boolean;
  problem?: string;
  trained_at?: string;
  train_records?: number;
  vocab_size?: number;
  human_review_records_available?: number;
  evaluation?: Record<string, EvalRow>;
  data?: { train_records: number; human_review_records: number; test_records: number; augmented_multi_aspect_records?: number };
}

const EVAL_LABELS: Record<string, string> = {
  rules_only: "Chỉ luật từ khóa",
  model_only: "Chỉ mô hình",
  hybrid: "Luật + mô hình",
};

const PROBLEM_TEXT: Record<string, string> = {
  numpy_missing: "Máy chủ chưa cài thư viện numpy.",
  not_trained: "Mô hình chưa được huấn luyện.",
  load_failed: "Tệp mô hình bị hỏng, cần huấn luyện lại.",
  disabled: "Mô hình đang tắt.",
};

const pct = (x?: number) => (typeof x === "number" ? `${(x * 100).toFixed(1)}%` : "—");

export function LocalModelCard({ role, onToast }: { role: RoleType; onToast?: (msg: string) => void }) {
  const [status, setStatus] = useState<LocalModelStatus | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "toggle" | "retrain">("");
  const isAdmin = role === "administrator";

  const load = useCallback(async () => {
    try {
      setStatus(await apiRequest<LocalModelStatus>("/api/ai/local-model", role));
      setError("");
    } catch (e: any) {
      setError(String(e?.message || e));
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async () => {
    if (!status) return;
    setBusy("toggle");
    try {
      await apiRequest("/api/ai/local-model", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !status.enabled }),
      });
      onToast?.(!status.enabled ? "Đã bật mô hình AI cục bộ cho dữ liệu nhập mới." : "Đã tắt mô hình AI cục bộ, hệ thống chỉ dùng luật từ khóa.");
      await load();
    } catch (e: any) {
      onToast?.(`Lỗi: ${e?.message || e}`);
    } finally {
      setBusy("");
    }
  };

  const retrain = async () => {
    setBusy("retrain");
    try {
      const res = await apiRequest<any>("/api/ai/local-model/retrain", role, { method: "POST" });
      onToast?.(`Đã huấn luyện lại mô hình trong ${res.train_seconds} giây.`);
      await load();
    } catch (e: any) {
      onToast?.(`Lỗi khi train: ${e?.message || e}`);
    } finally {
      setBusy("");
    }
  };

  const evalRows = Object.entries(status?.evaluation || {});

  return (
    <Card>
      <CardHeader>
        <div className="flex w-full flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-brand-ink" />
              <CardTitle>Mô hình AI cục bộ</CardTitle>
              {status && (
                <Badge variant={status.enabled && status.trained ? "positive" : "neutral"}>
                  {!status.trained ? "Chưa train" : status.enabled ? "Đang bật" : "Đang tắt"}
                </Badge>
              )}
            </div>
            <CardDescription>
              Chạy ngay trên máy chủ, không gọi API bên ngoài. Cờ cảnh báo an toàn vẫn do luật xác định quyết định.
            </CardDescription>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={toggle}
                disabled={!status?.trained || busy !== ""}
>
                {busy === "toggle" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {status?.enabled ? "Tắt" : "Bật"}
              </Button>
              <Button variant="primary"
                size="sm"
                onClick={retrain}
                disabled={busy !== "" || status?.problem === "numpy_missing"}
>
                {busy === "retrain" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Huấn luyện lại
              </Button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {error && <div className="text-xs text-danger-ink">{error}</div>}
        {status?.problem && (
          <p role="alert" className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {PROBLEM_TEXT[status.problem] || "Mô hình không chạy."} Hệ thống chỉ còn dùng luật từ khóa nên dễ bỏ sót chủ đề hơn.
          </p>
        )}
        {status && (
          <div className="space-y-3 text-xs text-soft">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Huấn luyện gần nhất", val: status.trained_at ? formatDateTimeVn(status.trained_at) : "—" },
                { label: "Phản hồi đã học", val: status.data?.train_records ?? status.train_records ?? "—" },
                { label: "Nhãn từ kiểm duyệt", val: status.data?.human_review_records ?? 0 },
                { label: "Nhãn mới chờ học", val: status.human_review_records_available ?? 0 },
              ].map((x) => (
                <div key={x.label} className="rounded-lg border border-line bg-inset p-2.5">
                  <div className="text-[11px] text-soft">{x.label}</div>
                  <div className="mt-0.5 font-semibold tabular-nums text-ink">{x.val}</div>
                </div>
              ))}
            </div>
            {evalRows.length > 0 && (
              <div className="scroll-thin overflow-x-auto" tabIndex={0} role="region" aria-label="Kết quả đo mô hình, cuộn ngang để xem thêm"><table className="ui-table">
                <thead>
                  <tr>
                    <th>Cách phân loại (tập mỗi câu một chủ đề)</th>
                    <th className="text-right">F1 chủ đề</th>
                    <th className="text-right">F1 cảm xúc</th>
                    <th className="text-right">Không gán được</th>
                  </tr>
                </thead>
                <tbody>
                  {evalRows.map(([k, r]) => (
                    <tr key={k} className={`border-b border-line ${k === "hybrid" ? "font-semibold text-ink" : ""}`}>
                      <td>{EVAL_LABELS[k] || k}</td>
                      <td className="text-right tabular-nums">{pct(r.theme_macro_f1)}</td>
                      <td className="text-right tabular-nums">{pct(r.aspect_sentiment_e2e_macro_f1)}</td>
                      <td className="text-right tabular-nums">
                        {r.abstentions}/{r.records}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            {evalRows.length > 0 && (
              <p className="text-xs leading-relaxed text-ink">
                Tập đo này chỉ gắn một chủ đề cho mỗi câu, còn “Luật + mô hình” tách nhiều ý trong một câu. Ý tìm thêm bị tính là
                sai, nên điểm ở đây chưa phản ánh đúng cách đang dùng. Cần đo lại trên bộ câu gắn nhiều chủ đề do người duyệt.
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-soft">
              Số liệu đo trên dữ liệu tổng hợp của nhóm, chưa phải dữ liệu thật của Song Nhật — chỉ dùng để so sánh các cách
              phân loại, không dùng để nghiệm thu AT 01/AT 02. Mỗi lần nhân viên sửa hoặc duyệt nhãn, bấm “Huấn luyện lại” để mô hình
              học thêm.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
