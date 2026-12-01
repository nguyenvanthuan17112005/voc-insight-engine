import React, { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface IntakeViewProps {
  role: RoleType;
  data: any;
  onToast: (msg: string) => void;
}

export function IntakeView({ role, data, onToast }: IntakeViewProps) {
  const [schema, setSchema] = useState("service_case_feedback");
  const [file, setFile] = useState<File | null>(null);
  const [output, setOutput] = useState("Chọn tệp CSV để kiểm định hoặc nạp batch...");

  const runAction = async (endpoint: string, okMsg: string) => {
    if (!file) return onToast("Vui lòng chọn file CSV trước.");
    const fd = new FormData();
    fd.append("schema", schema);
    fd.append("file", file);
    try {
      const res = await apiRequest(endpoint, role, { method: "POST", body: fd });
      setOutput(JSON.stringify(res, null, 2));
      onToast(okMsg);
    } catch (e: any) {
      onToast(`Lỗi: ${e.message}`);
    }
  };

  return (
    <div className="animate-view-in space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>{VI_WORKSPACE.intake.reconcileTitle}</CardTitle>
              <CardDescription>Lô dữ liệu: {data.coverage?.batch_id || "Chưa có"}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="p-2">{VI_WORKSPACE.intake.colSource}</th><th className="p-2">{VI_WORKSPACE.intake.colExpected}</th><th className="p-2">{VI_WORKSPACE.intake.colAccepted}</th><th className="p-2">{VI_WORKSPACE.intake.colQuarantined}</th>
                </tr>
              </thead>
              <tbody>
                {(data.coverage?.reconciliation || []).map((r: any) => (
                  <tr key={r.source_file} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="p-2 font-semibold">{r.source_file}</td>
                    <td className="p-2 tabular-nums">{r.rows_expected}</td>
                    <td className="p-2 tabular-nums">{r.rows_accepted}</td>
                    <td className="p-2 tabular-nums">{r.rows_quarantined}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>{VI_WORKSPACE.intake.validatorTitle}</CardTitle>
              <CardDescription>Kiểm định hoặc nạp thẳng qua quy trình xử lý 5 lớp</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-2.5 flex flex-wrap gap-2">
              <select
                value={schema}
                onChange={(e) => setSchema(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="service_case_feedback">service_case_feedback</option>
                <option value="curated_correspondence">curated_correspondence</option>
                <option value="survey_response">survey_response</option>
              </select>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700"
              />
              <Button size="sm" onClick={() => runAction("/api/intake/validate", "Kiểm định CSV hoàn tất!")}>
                Kiểm định CSV
              </Button>
              <Button variant="primary" size="sm" onClick={() => runAction("/api/intake/ingest", "Đã nạp lô dữ liệu qua quy trình 5 lớp!")}>
                Nạp &amp; Chạy quy trình 5 lớp
              </Button>
            </div>
            <pre className="max-h-44 overflow-auto rounded-lg bg-slate-100 p-3 text-[11.5px] dark:bg-slate-800/80">{output}</pre>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>{VI_WORKSPACE.intake.quarantineTitle} ({data.quarantine_count || 0} dòng)</CardTitle>
            <CardDescription>Bản ghi bị từ chối hoặc vượt ngưỡng ký tự không bị cắt cụt ngầm (DAT-03)</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="p-2">{VI_WORKSPACE.intake.colSource}</th><th className="p-2">{VI_WORKSPACE.intake.colRecordId}</th><th className="p-2">{VI_WORKSPACE.intake.colReason}</th><th className="p-2">{VI_WORKSPACE.intake.colRawPreview}</th>
                </tr>
              </thead>
              <tbody>
                {(data.quarantine_rows || []).map((q: any, idx: number) => (
                  <tr key={idx} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="p-2">{q._source_file}</td>
                    <td className="p-2 font-semibold">{q.record_id || "MISSING"}</td>
                    <td className="p-2"><Badge variant="negative">{q.quarantine_reason || q.reason || "invalid"}</Badge></td>
                    <td className="max-w-md p-2 text-slate-600 dark:text-slate-300">{String(q.text || "").slice(0, 140)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
