import { useState } from "react";
import { Menu, Moon, MoreHorizontal, RefreshCw, Rows3, Sun } from "lucide-react";
import { VoiceWaveLoader } from "@/components/loading";
import { Button } from "@/components/ui/button";
import { formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData, ViewType } from "@/types/voc";

export type DensityMode = "comfortable" | "compact";

const VIEW_TITLES: Record<ViewType, string> = {
  overview: "Tổng quan",
  explorer: "Phản hồi khách hàng",
  themes: "Chủ đề và cảm xúc",
  review: "Kiểm duyệt kết quả AI",
  priority: "Phản ánh cần ưu tiên",
  intake: "Nhập liệu và xử lý lỗi",
  reports: "Báo cáo và xuất dữ liệu",
  governance: "Quản trị và kiểm toán",
  copilot: "Trợ lý phân tích AI",
  live: "Thử trực tiếp",
};

interface TopbarProps {
  view: ViewType;
  overview: OverviewData | null;
  dark: boolean;
  density: DensityMode;
  loading?: boolean;
  onToggleDark: () => void;
  onToggleDensity: () => void;
  onOpenMobile: () => void;
  onRefresh: () => void;
}

export function Topbar({
  view,
  overview,
  dark,
  density,
  loading = false,
  onToggleDark,
  onToggleDensity,
  onOpenMobile,
  onRefresh,
}: TopbarProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const itemCountText = overview ? `${formatNumberVi(overview.units.item_count)} phản hồi` : "Đang tải…";
  const caseCountText = overview ? `${formatNumberVi(overview.units.known_case_count)} vụ việc` : "—";

  return (
    <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-line bg-[#FAF9F6]/90 px-4 py-2.5 backdrop-blur-md lg:px-7 dark:bg-[#161920]/90">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="shrink-0 rounded-lg border border-line bg-white p-2 text-soft hover:bg-slate-50 lg:hidden dark:bg-zinc-900"
          aria-label={VI_WORKSPACE.topbar.openMenu}
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="ui-title shrink-0 whitespace-nowrap sm:text-lg lg:text-xl">
              {VIEW_TITLES[view]}
            </h1>

            {/* Single Combined Status Chip with Popover */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setStatusOpen(true)}
                onBlur={() => setStatusOpen(false)}
                onMouseEnter={() => setStatusOpen(true)}
                onMouseLeave={() => setStatusOpen(false)}
                title="Dữ liệu giả lập để trình diễn, không dùng cho nghiệm thu chính thức"
                aria-label={`Dữ liệu mẫu, ${itemCountText}. Nhấn để xem chi tiết kết nối`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-500/15 dark:text-emerald-300"
              >
                <span className={`h-2 w-2 rounded-full bg-emerald-500 ${loading ? "animate-pulse" : ""}`} />
                <span className="tabular-nums">
                  Dữ liệu mẫu · {itemCountText}
                </span>
              </button>

              {statusOpen && (
                <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-xl border border-line bg-white p-3.5 text-xs shadow-lg dark:bg-[#1B1F27]">
                  <div className="flex items-center justify-between font-semibold text-ink">
                    <span>{loading ? "Đang cập nhật dữ liệu…" : "Đã kết nối máy chủ"}</span>
                    <span className="tabular-nums text-brand-ink">{caseCountText}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-soft">
                    Dữ liệu giả lập để trình diễn, không dùng cho nghiệm thu chính thức.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop & Tablet Actions (>=768px) */}
      <div className="hidden shrink-0 items-center gap-2 md:flex">
        <Button
          onClick={onToggleDensity}
          aria-label={`Mật độ hiển thị: ${density === "compact" ? "Gọn" : "Thoáng"}`}
          aria-pressed={density === "compact"}
          title="Mật độ hiển thị: Thoáng / Gọn"
          className="px-2.5"
        >
          <Rows3 className="h-4 w-4" />
        </Button>

        <Button
          onClick={onToggleDark}
          aria-label={VI_WORKSPACE.topbar.toggleThemeAria}
          aria-pressed={dark}
          title={dark ? VI_WORKSPACE.topbar.switchToLight : VI_WORKSPACE.topbar.switchToDark}
          className="px-2.5"
        >
          {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
        </Button>

        <Button
          onClick={onRefresh}
          aria-label="Làm mới dữ liệu"
          title="Làm mới dữ liệu"
          className="px-2.5"
        >
          {loading ? (
            <VoiceWaveLoader size="sm" label="Đang làm mới dữ liệu" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Mobile Actions (<768px): "⋯" menu */}
      <div className="relative flex shrink-0 items-center gap-1.5 md:hidden">
        <Button
          size="sm"
          onClick={() => setMoreOpen((v) => !v)}
          aria-label="Mở tùy chọn hiển thị và trạng thái"
          aria-expanded={moreOpen}
          title="Tùy chọn hiển thị"
          className="px-2.5"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>

        {moreOpen && (
          <div className="absolute right-0 top-full z-30 mt-2 w-64 space-y-2 rounded-xl border border-line bg-white p-3 text-xs shadow-lg dark:bg-[#1B1F27]">
            <div className="rounded-lg bg-inset p-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-brand-ink">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Dữ liệu mẫu · {itemCountText}
              </div>
              <div className="mt-1 text-soft">
                {loading ? "Đang cập nhật…" : "Đã kết nối"} · {caseCountText}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onToggleDensity();
                setMoreOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-soft hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <span>Mật độ hiển thị</span>
              <span className="font-semibold">{density === "compact" ? "Gọn" : "Thoáng"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleDark();
                setMoreOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-soft hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <span>Giao diện</span>
              <span className="font-semibold">{dark ? "Tối" : "Sáng"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRefresh();
                setMoreOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-soft hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <span>Làm mới dữ liệu</span>
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
