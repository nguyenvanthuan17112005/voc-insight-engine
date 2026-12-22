import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest, getSessionAuth } from "@/lib/api";
import { label, ROLE_LABEL } from "@/lib/labels";
import type { RoleType } from "@/types/voc";

interface Account {
  username: string;
  display_name: string;
  role: string;
  is_active: boolean;
  revoked_at: string;
  active_sessions: number;
}

type Action = "signout" | "lock" | "unlock";

const CONFIRM: Record<Action, (name: string) => string> = {
  signout: (name) => `Đăng xuất ${name} khỏi mọi thiết bị? Người này vẫn đăng nhập lại được.`,
  lock: (name) => `Khóa ${name}? Người này bị đăng xuất ngay và không đăng nhập lại được cho đến khi mở khóa.`,
  unlock: (name) => `Mở khóa ${name}? Người này sẽ đăng nhập lại được.`,
};

const DONE: Record<Action, (name: string) => string> = {
  signout: (name) => `Đã đăng xuất ${name} khỏi mọi thiết bị.`,
  lock: (name) => `Đã khóa ${name}.`,
  unlock: (name) => `Đã mở khóa ${name}.`,
};

export function AccountsCard({ role, onToast }: { role: RoleType; onToast?: (msg: string) => void }) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ username: string; action: Action } | null>(null);
  const [busy, setBusy] = useState(false);
  const me = getSessionAuth()?.username;

  const load = useCallback(async () => {
    try {
      setAccounts((await apiRequest<{ users: Account[] }>("/api/auth/users", role)).users);
      setError("");
    } catch (e: any) {
      setError(String(e?.message || e));
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async () => {
    if (!pending) return;
    const { username, action } = pending;
    setBusy(true);
    try {
      await apiRequest(action === "unlock" ? "/api/auth/reactivate" : "/api/auth/revoke", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, deactivate_user: action === "lock" }),
      });
      onToast?.(DONE[action](username));
      await load();
    } catch (e: any) {
      onToast?.(`Lỗi: ${e?.message || e}`);
    } finally {
      setPending(null);
      setBusy(false);
    }
  };

  return (
    <Card data-testid="accounts-card">
      <CardHeader>
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-brand-ink" />
            <CardTitle>Tài khoản</CardTitle>
          </div>
          <CardDescription>Xem ai đang đăng nhập, đăng xuất từ xa hoặc khóa tài khoản. Mọi thao tác đều được ghi nhật ký.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger-ink">
            Không tải được danh sách tài khoản: {error}
            <Button size="sm" onClick={load}>Thử lại</Button>
          </div>
        )}
        {!accounts && !error && <div className="text-sm text-soft">Đang tải danh sách tài khoản…</div>}
        <ul className="divide-y divide-line">
          {(accounts || []).map((a) => {
            const isMe = a.username === me;
            const asking = pending?.username === a.username ? pending.action : null;
            const ask = (action: Action) => setPending({ username: a.username, action });
            return (
              <li key={a.username} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    {a.display_name || a.username}
                    <Badge variant={a.is_active ? "positive" : "negative"}>{a.is_active ? "Đang hoạt động" : "Đã khóa"}</Badge>
                    {isMe && <Badge variant="neutral">Bạn</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-soft">
                    {a.username} · {label(ROLE_LABEL, a.role)} ·{" "}
                    {a.active_sessions > 0 ? `${a.active_sessions} phiên đang đăng nhập` : "Không đăng nhập"}
                  </div>
                </div>
                {!isMe && !asking && (
                  <div className="flex gap-2">
                    {a.is_active ? (
                      <>
                        {a.active_sessions > 0 && (
                          <Button size="sm" disabled={busy} onClick={() => ask("signout")}>Đăng xuất</Button>
                        )}
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => ask("lock")}>Khóa</Button>
                      </>
                    ) : (
                      <Button size="sm" disabled={busy} onClick={() => ask("unlock")}>Mở khóa</Button>
                    )}
                  </div>
                )}
                {asking && (
                  <div role="group" aria-label="Xác nhận thao tác" className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-inset p-3 text-sm text-soft">
                    <span className="min-w-0 flex-1 basis-64">{CONFIRM[asking](a.display_name || a.username)}</span>
                    <Button size="sm" disabled={busy} onClick={() => setPending(null)}>Hủy</Button>
                    <Button size="sm" variant={asking === "lock" ? "danger" : "ok"} disabled={busy} onClick={run} autoFocus>
                      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Xác nhận
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}