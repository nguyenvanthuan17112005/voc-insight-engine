import { useReducedMotion } from "motion/react";

function ShimmerBlock({ className = "" }: { className?: string }) {
  const reducedMotion = Boolean(useReducedMotion());
  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-slate-200/70 dark:bg-zinc-800/70 ${className}`}
    >
      {!reducedMotion && <div className="voc-shimmer-wave absolute inset-0" />}
    </div>
  );
}

/** Tổng quan: 4 thẻ số + 2 thẻ việc cần làm + 2 thẻ biểu đồ */
export function OverviewSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <ShimmerBlock key={i} className="h-[138px]" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ShimmerBlock className="h-[112px]" />
        <ShimmerBlock className="h-[112px]" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ShimmerBlock className="h-[290px] lg:col-span-8" />
        <ShimmerBlock className="h-[290px] lg:col-span-4" />
      </div>
    </div>
  );
}

/** Phản hồi khách hàng / Kiểm duyệt / Ưu tiên: thanh tìm kiếm + 8 dòng + panel chi tiết */
export function ListDetailSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <ShimmerBlock className="h-12" />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-2.5 xl:col-span-7">
          {Array.from({ length: 8 }).map((_, i) => (
            <ShimmerBlock key={i} className="h-[70px]" />
          ))}
        </div>
        <div className="hidden xl:col-span-5 xl:block">
          <ShimmerBlock className="h-[440px]" />
        </div>
      </div>
    </div>
  );
}

/** Báo cáo / Quản trị / Nhập liệu: tiêu đề + bảng 6 dòng */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="space-y-3">
      <ShimmerBlock className="h-12" />
      <ShimmerBlock className="h-10" />
      {Array.from({ length: rows }).map((_, i) => (
        <ShimmerBlock key={i} className="h-14" />
      ))}
    </div>
  );
}

/** Trợ lý AI: ô hỏi + 3 nhóm câu hỏi gợi ý */
export function CopilotSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-5">
      <ShimmerBlock className="h-14" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <ShimmerBlock key={i} className="h-[150px]" />
        ))}
      </div>
    </div>
  );
}
