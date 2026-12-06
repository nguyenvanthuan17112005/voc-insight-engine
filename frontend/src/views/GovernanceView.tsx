import React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";

export function GovernanceView({ data }: { data: any }) {
  return (
    <div className="animate-view-in space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Ranh giới loại trừ tuyệt đối (EX-01 → EX-06)</CardTitle>
              <CardDescription>Khóa cứng ở tầng kiến trúc theo RFP SongNhat AI-12</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {(data.exclusions || []).map((ex: any) => (
              <div key={ex.code} className="flex items-center justify-between border-b border-slate-100 py-2 text-xs dark:border-slate-800">
                <span><strong>{ex.code}</strong> — {ex.title}</span>
                <Badge variant="positive">{VI_WORKSPACE.governance.enforced}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>{VI_WORKSPACE.governance.taxonomyTitle}</CardTitle>
              <CardDescription>Danh mục chủ đề đã ký duyệt (configs/taxonomy_v0.1.csv)</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="p-2">Mã</th><th className="p-2">{VI_WORKSPACE.governance.colThemeName}</th><th className="p-2">{VI_WORKSPACE.governance.colMandatory}</th><th className="p-2">{VI_WORKSPACE.governance.colExclusions}</th>
                </tr>
              </thead>
              <tbody>
                {(data.taxonomy || []).map((t: any) => (
                  <tr key={t.theme_id} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="p-2 font-semibold">{t.theme_id}</td>
                    <td className="p-2">{t.theme_name}</td>
                    <td className="p-2"><Badge variant={t.mandatory === "yes" ? "default" : "neutral"}>{t.mandatory === "yes" ? VI_WORKSPACE.governance.yes : VI_WORKSPACE.governance.no}</Badge></td>
                    <td className="p-2 text-slate-500 dark:text-slate-400">{t.exclusions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>{VI_WORKSPACE.governance.auditTitle}</CardTitle>
            <CardDescription>Lưu vết bất biến quyết định của nhân viên kiểm duyệt (INS-08)</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="p-2">{VI_WORKSPACE.governance.colTime}</th><th className="p-2">{VI_WORKSPACE.governance.colRecord}</th><th className="p-2">{VI_WORKSPACE.governance.colReviewer}</th><th className="p-2">{VI_WORKSPACE.governance.colReason}</th>
                </tr>
              </thead>
              <tbody>
                {(data.audit_trail || []).map((a: any, i: number) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="p-2">{a.corrected_at}</td>
                    <td className="p-2 font-semibold">{a.record_id}</td>
                    <td className="p-2">{a.reviewer}</td>
                    <td className="p-2">{a.reason}</td>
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
