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
      onToast?.(`Đã train lại mô hình trong ${res.train_seconds} giây.`);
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
              <BrainCircuit className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <CardTitle className="font-sans text-[15px] font-semibold normal-case tracking-normal">Mô hình AI cục bộ</CardTitle>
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
                className="rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none"
              >
                {busy === "toggle" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {status?.enabled ? "Tắt" : "Bật"}
              </Button>
              <Button
                size="sm"
                onClick={retrain}
                disabled={busy !== ""}
                className="rounded-lg border-emerald-600 bg-emerald-700 font-sans text-xs font-semibold normal-case tracking-normal text-white shadow-none hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
              >
                {busy === "retrain" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Train lại
              </Button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {error && <div className="text-xs text-rose-600 dark:text-rose-400">{error}</div>}
        {status && (
          <div className="space-y-3 text-xs text-slate-600 dark:text-zinc-300">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Lần train gần nhất", val: status.trained_at ? formatDateTimeVn(status.trained_at) : "—" },
                { label: "Bản ghi train", val: status.data?.train_records ?? status.train_records ?? "—" },
                { label: "Nhãn từ kiểm duyệt", val: status.data?.human_review_records ?? 0 },
                { label: "Nhãn mới chờ học", val: status.human_review_records_available ?? 0 },
              ].map((x) => (
                <div key={x.label} className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">{x.label}</div>
                  <div className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-zinc-100">{x.val}</div>
                </div>
              ))}
            </div>
            {evalRows.length > 0 && (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="p-2">Cách phân loại (tập test)</th>
                    <th className="p-2 text-right">F1 chủ đề</th>
                    <th className="p-2 text-right">F1 cảm xúc</th>
                    <th className="p-2 text-right">Không gán được</th>
                  </tr>
                </thead>
                <tbody>
                  {evalRows.map(([k, r]) => (
                    <tr key={k} className={`border-b border-slate-100 dark:border-slate-800/70 ${k === "hybrid" ? "font-semibold text-slate-900 dark:text-zinc-100" : ""}`}>
                      <td className="p-2">{EVAL_LABELS[k] || k}</td>
                      <td className="p-2 text-right tabular-nums">{pct(r.theme_macro_f1)}</td>
                      <td className="p-2 text-right tabular-nums">{pct(r.aspect_sentiment_e2e_macro_f1)}</td>
                      <td className="p-2 text-right tabular-nums">
                        {r.abstentions}/{r.records}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400">
              Số liệu đo trên dữ liệu tổng hợp của nhóm, chưa phải dữ liệu thật của Song Nhật — chỉ dùng để so sánh các cách
              phân loại, không dùng để nghiệm thu AT 01/AT 02. Mỗi lần nhân viên sửa hoặc duyệt nhãn, bấm “Train lại” để mô hình
              học thêm.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
