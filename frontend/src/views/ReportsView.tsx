import React, { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";
import { stageLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface ReportsViewProps {
  role: RoleType;
  reportsData: any;
  actionsList: any[];
  onReload: () => void;
  onToast: (msg: string) => void;
}

export function ReportsView({ role, reportsData, actionsList, onReload, onToast }: ReportsViewProps) {
  const [actProposal, setActProposal] = useState("");
  const [actOwner, setActOwner] = useState("Service_Lead");
  const [actEvId, setActEvId] = useState("REC_CORR_00005");

  return (
    <div className="animate-view-in space-y-4">
      <Card>
        <CardHeader className="flex-wrap gap-2">
          <div>
            <CardTitle>{VI_WORKSPACE.reports.registryTitle}</CardTitle>
            <CardDescription>Phê duyệt yêu cầu người phụ trách định danh. Mọi chỉnh sửa nhãn sẽ tự động chuyển báo cáo cũ thành bản thay thế.</CardDescription>
          </div>
          <div className="flex gap-2">
            <a
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              href="/api/reports/export?format=md"
              target="_blank"
              rel="noreferrer"
            >
              ⬇ Tải Markdown
            </a>
            <a
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              href="/api/reports/export?format=csv"
              target="_blank"
              rel="noreferrer"
            >
              ⬇ Xuất CSV
            </a>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiRequest("/api/reports/generate", role, { method: "POST" });
                  onToast("Đã tổng hợp báo cáo mới!");
                  onReload();
                } catch (e: any) {
                  onToast(`Lỗi: ${e.message}`);
                }
              }}
            >
              + Tạo báo cáo mới
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="p-2">{VI_WORKSPACE.reports.colReportId}</th><th className="p-2">{VI_WORKSPACE.reports.colSnapshot}</th><th className="p-2">{VI_WORKSPACE.reports.colStatus}</th><th className="p-2">{VI_WORKSPACE.reports.colOwner}</th><th className="p-2">{VI_WORKSPACE.reports.colAction}</th>
                </tr>
              </thead>
              <tbody>
                {(reportsData.reports || []).map((r: any) => (
                  <tr key={r.report_id} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="p-2 font-semibold">{r.report_id}</td>
                    <td className="p-2">{r.snapshot_id}</td>
                    <td className="p-2"><Badge variant={r.status === "approved" ? "positive" : "mixed"}>{stageLabelVi(r.status)}</Badge></td>
                    <td className="p-2">{r.named_owner || "—"}</td>
                    <td className="p-2">
                      <Button
                        variant="ok"
                        size="sm"
                        onClick={async () => {
                          try {
                            await apiRequest(`/api/reports/${r.report_id}/transition`, role, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ status: "approved", named_owner: "VoC_Lead_SongNhat", reason: "Approved" }),
                            });
                            onToast(VI_WORKSPACE.app.approvedReport(r.report_id));
                            onReload();
                          } catch (e: any) {
                            onToast(`Lỗi: ${e.message}`);
                          }
                        }}
                      >
                        {VI_WORKSPACE.reports.approveBtn}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>{VI_WORKSPACE.reports.actionsTitle}</CardTitle>
            <CardDescription>Đề xuất cải tiến nội bộ — không ghi ngược vào CRM</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap gap-2">
            <input
              value={actProposal}
              onChange={(e) => setActProposal(e.target.value)}
              placeholder="Đề xuất hành động nội bộ..."
              className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              value={actOwner}
              onChange={(e) => setActOwner(e.target.value)}
              className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              value={actEvId}
              onChange={(e) => setActEvId(e.target.value)}
              className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                try {
                  await apiRequest("/api/actions", role, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      theme_id: "product_quality",
                      proposal: actProposal,
                      owner: actOwner,
                      evidence_record_id: actEvId,
                    }),
                  });
                  setActProposal("");
                  onToast("Đã thêm hành động nội bộ mới!");
                  onReload();
                } catch (e: any) {
                  onToast(`Lỗi: ${e.message}`);
                }
              }}
            >
              Thêm
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="p-2">Mã</th><th className="p-2">Đề xuất hành động</th><th className="p-2">Phụ trách</th><th className="p-2">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {actionsList.map((a) => (
                  <tr key={a.action_id} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="p-2">{a.action_id}</td>
                    <td className="p-2">{a.title || a.proposal}</td>
                    <td className="p-2">{a.owner}</td>
                    <td className="space-x-1 p-2">
                      <Badge>{a.status}</Badge>
                      <Button
                        size="sm"
                        onClick={async () => {
                          await apiRequest(`/api/actions/${a.action_id}`, role, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ decision: "accepted" }),
                          });
                          onReload();
                        }}
                      >
                        Tiếp nhận
                      </Button>
                      <Button
                        size="sm"
                        onClick={async () => {
                          await apiRequest(`/api/actions/${a.action_id}`, role, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ decision: "implemented" }),
                          });
                          onReload();
                        }}
                      >
                        Hoàn thành
                      </Button>
                    </td>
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
