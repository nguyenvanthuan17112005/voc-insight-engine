import { useState } from "react";
import { ArrowUpRight, Menu, Moon, MoreHorizontal, RefreshCw, Rows3, Sun } from "lucide-react";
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
};

const VIEW_SUBTITLES: Record<ViewType, string> = {
  overview: "Bức tranh chung về phản hồi khách hàng và việc cần xử lý hôm nay.",
  explorer: "Tìm, lọc và xem bằng chứng gốc của từng phản hồi.",
  themes: "Xem các chủ đề nổi bật, tỷ lệ cảm xúc và thử phân loại câu mẫu.",
  review: "Xác nhận hoặc sửa nhãn AI trước khi đưa vào báo cáo.",
  priority: "Phản hồi có dấu hiệu sự cố hoặc an toàn, cần người kiểm tra.",
  intake: "Nạp tệp phản hồi mới và kiểm tra các dòng bị cách ly.",
  reports: "Tạo, duyệt, xuất báo cáo và theo dõi hành động khắc phục.",
  governance: "Xem giới hạn vận hành, danh mục chủ đề và nhật ký thay đổi.",
  copilot: "Hỏi đáp tiếng Việt trên dữ liệu trong hệ thống kèm trích dẫn gốc.",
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
  onGoReports: () => void;
  onGoExplorer: () => void;
}

const calmBtn =
  "rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none";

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
  onGoReports,
  onGoExplorer,
}: TopbarProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const showExplorerCta = view === "overview" || view === "themes";
  const showReportsCta = view === "explorer" || view === "priority" || view === "review";

  const itemCountText = overview ? `${formatNumberVi(overview.units.item_count)} phản hồi` : "Đang tải…";
  const caseCountText = overview ? `${formatNumberVi(overview.units.known_case_count)} vụ việc` : "—";

  return (
    <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-[#FAF9F6]/90 px-4 py-2.5 backdrop-blur-md lg:px-7 dark:border-zinc-800/80 dark:bg-[#161920]/90">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="shrink-0 rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          aria-label={VI_WORKSPACE.topbar.openMenu}
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="shrink-0 whitespace-nowrap font-display text-base font-semibold tracking-tight text-slate-900 sm:text-lg lg:text-xl dark:text-zinc-50">
              {VIEW_TITLES[view]}
            </h1>

            {/* Single Combined Status Chip with Popover */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setStatusOpen((v) => !v)}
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
                <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-lg dark:border-zinc-700 dark:bg-[#1B1F27]">
                  <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-zinc-100">
                    <span>{loading ? "Đang cập nhật dữ liệu…" : "Đã kết nối máy chủ"}</span>
                    <span className="tabular-nums text-emerald-700 dark:text-emerald-400">{caseCountText}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-zinc-300">
                    Dữ liệu giả lập để trình diễn, không dùng cho nghiệm thu chính thức.
                  </p>
                </div>
              )}
            </div>
          </div>
          <p className="mt-0.5 hidden truncate text-xs text-slate-600 sm:block dark:text-zinc-300">
            {VIEW_SUBTITLES[view]}
          </p>
        </div>
      </div>

      {/* Desktop & Tablet Actions (>=768px) */}
      <div className="hidden shrink-0 items-center gap-2 md:flex">
        {showReportsCta && (
          <Button
            variant="primary"
            onClick={onGoReports}
            className={`${calmBtn} border-emerald-600 bg-emerald-700 font-semibold text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950`}
          >
            Báo cáo tổng hợp
          </Button>
        )}
        {showExplorerCta && (
          <Button
            variant="primary"
            onClick={onGoExplorer}
            className={`${calmBtn} border-emerald-600 bg-emerald-700 font-semibold text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950`}
          >
            {VI_WORKSPACE.topbar.openExplorer} <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        )}

        <Button
          onClick={onToggleDensity}
          aria-label={`Mật độ hiển thị: ${density === "compact" ? "Gọn" : "Thoáng"}`}
          aria-pressed={density === "compact"}
          title="Mật độ hiển thị: Thoáng / Gọn"
          className={`${calmBtn} px-2.5`}
        >
          <Rows3 className="h-4 w-4" />
        </Button>

        <Button
          onClick={onToggleDark}
          aria-label={VI_WORKSPACE.topbar.toggleThemeAria}
          aria-pressed={dark}
          title={dark ? VI_WORKSPACE.topbar.switchToLight : VI_WORKSPACE.topbar.switchToDark}
          className={`${calmBtn} px-2.5`}
        >
          {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
        </Button>

        <Button
          onClick={onRefresh}
          aria-label="Làm mới dữ liệu"
          title="Làm mới dữ liệu"
          className={`${calmBtn} px-2.5`}
        >
          {loading ? (
            <VoiceWaveLoader size="sm" label="Đang làm mới dữ liệu" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Mobile Actions (<768px): Primary CTA + "⋯" Menu */}
      <div className="relative flex shrink-0 items-center gap-1.5 md:hidden">
        {showReportsCta && (
          <Button
            variant="primary"
            size="sm"
            onClick={onGoReports}
            className={`${calmBtn} border-emerald-600 bg-emerald-700 font-semibold text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950`}
          >
            Báo cáo
          </Button>
        )}
        {showExplorerCta && (
          <Button
            variant="primary"
            size="sm"
            onClick={onGoExplorer}
            className={`${calmBtn} border-emerald-600 bg-emerald-700 font-semibold text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950`}
          >
            Tra cứu
          </Button>
        )}

        <Button
          size="sm"
          onClick={() => setMoreOpen((v) => !v)}
          aria-label="Mở tùy chọn hiển thị và trạng thái"
          aria-expanded={moreOpen}
          title="Tùy chọn hiển thị"
          className={`${calmBtn} px-2.5`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>

        {moreOpen && (
          <div className="absolute right-0 top-full z-30 mt-2 w-64 space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-zinc-700 dark:bg-[#1B1F27]">
            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-zinc-900">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Dữ liệu mẫu · {itemCountText}
              </div>
              <div className="mt-1 text-slate-600 dark:text-zinc-300">
                {loading ? "Đang cập nhật…" : "Đã kết nối"} · {caseCountText}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onToggleDensity();
                setMoreOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
