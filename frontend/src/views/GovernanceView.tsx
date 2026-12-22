import React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { auditActionVi, formatDateTimeVn, THEME_LABELS } from "@/lib/api";
import { formatActorLabel, formatAuditTarget, humanizeBackendText } from "@/lib/labels";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import { AccountsCard } from "@/components/AccountsCard";
import { LocalModelCard } from "@/components/LocalModelCard";
import type { RoleType } from "@/types/voc";

const DEFAULT_EXCLUSIONS = [
  { code: "EX-01", title: "Không tự động gửi tin nhắn hoặc email trả lời khách hàng" },
  { code: "EX-02", title: "Không ghi ngược dữ liệu vào hệ thống CRM / ERP nguồn" },
  { code: "EX-03", title: "Không tự động gộp hồ sơ khách hàng thiếu mã định danh" },
  { code: "EX-04", title: "Không tự kết luận nguyên nhân gốc rễ sự cố kỹ thuật" },
  { code: "EX-05", title: "Không tư vấn kỹ thuật hoặc hướng dẫn sửa chữa thiết bị" },
  { code: "EX-06", title: "Không chấm điểm, xếp hạng hay đánh giá KPI nhân viên" },
];

export function GovernanceView({ data, role, onToast }: { data: any; role?: RoleType; onToast?: (msg: string) => void }) {
  const exclusions = (data?.exclusions && data.exclusions.length > 0) ? data.exclusions : DEFAULT_EXCLUSIONS;
  const auditRows = data?.audit_trail || [];
  return (
    <div className="animate-view-in space-y-4">
      {role === "administrator" && <AccountsCard role={role} onToast={onToast} />}
      {role && <LocalModelCard role={role} onToast={onToast} />}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                Giới hạn an toàn hệ thống
              </CardTitle>
              <CardDescription>Các quy tắc bảo vệ dữ liệu và ranh giới không tự động can thiệp</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {exclusions.map((ex: any, idx: number) => (
              <div
                key={ex.code}
                title={ex.code}
                className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-sm"
              >
                <span>
                  <strong>Giới hạn {idx + 1}:</strong> {ex.title}
                </span>
                <Badge variant="positive" title="Quy tắc bắt buộc, không thể tắt" className="gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {VI_WORKSPACE.governance.enforced}
                </Badge>
              </div>
            ))}
            <details className="mt-3 rounded-lg border border-line bg-inset px-3 py-2 text-xs text-soft">
              <summary className="cursor-pointer font-medium">Truy vết yêu cầu kỹ thuật</summary>
              <ul className="mt-2 space-y-1">
                {exclusions.map((ex: any) => (
                  <li key={ex.code}>
                    <strong>{ex.code}</strong>: {ex.title}
                  </li>
                ))}
              </ul>
            </details>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>
                  {VI_WORKSPACE.governance.taxonomyTitle}
                </CardTitle>
                <Badge variant="neutral">v0.1</Badge>
              </div>
              <CardDescription>Danh mục chủ đề đã ký duyệt</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="scroll-thin overflow-x-auto" tabIndex={0} role="region" aria-label="Danh mục chủ đề, cuộn ngang để xem thêm">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Mã</th><th>{VI_WORKSPACE.governance.colThemeName}</th><th>{VI_WORKSPACE.governance.colMandatory}</th><th>{VI_WORKSPACE.governance.colExclusions}</th>
                </tr>
              </thead>
              <tbody>
                {(data.taxonomy || []).map((t: any) => {
                  const isMandatory = t.mandatory === true || t.mandatory === "yes";
                  return (
                  <tr key={t.theme_id}>
                    <td className="font-semibold">{t.theme_id}</td>
                    <td>
                      <div
                        title={t.theme_name}
                        className="font-medium text-ink"
                      >
                        {t.theme_label_vi || THEME_LABELS[t.theme_name] || t.theme_name}
                      </div>
                    </td>
                    <td><Badge variant={isMandatory ? "default" : "neutral"}>{isMandatory ? VI_WORKSPACE.governance.yes : VI_WORKSPACE.governance.no}</Badge></td>
                    <td className="text-soft">{t.exclusions || "—"}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              {VI_WORKSPACE.governance.auditTitle}
            </CardTitle>
            <CardDescription>Lưu vết đầy đủ quyết định của nhân viên kiểm duyệt</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
            <table className="ui-table">
              <thead className="max-sm:hidden">
                <tr>
                  <th>{VI_WORKSPACE.governance.colTime}</th>
                  <th>{VI_WORKSPACE.governance.colRecord}</th>
                  <th>Người thao tác</th>
                  <th>{VI_WORKSPACE.governance.colReason}</th>
                </tr>
              </thead>
              <tbody>
                {auditRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-4 text-center text-xs text-slate-400">
                      Chưa có nhật ký kiểm duyệt hoặc thao tác hệ thống nào được ghi nhận.
                    </td>
                  </tr>
                ) : (
                  auditRows.map((a: any, i: number) => (
                    <tr key={i} className="max-sm:grid max-sm:grid-cols-2 max-sm:py-2">
                      <td className="whitespace-nowrap tabular-nums max-sm:py-1">{formatDateTimeVn(a.corrected_at)}</td>
                      <td className="font-medium whitespace-nowrap max-sm:py-1">
                        {formatAuditTarget(a.record_id)}
                      </td>
                      <td className="whitespace-nowrap max-sm:py-1">{formatActorLabel(a.reviewer)}</td>
                      <td className="max-sm:py-1">{humanizeBackendText(auditActionVi(a.reason))}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
