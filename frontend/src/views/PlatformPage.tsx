import React, { useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, Layers, ShieldCheck } from "lucide-react";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const LAYERS = [
  {
    code: "TẦNG 01",
    name: "Tiếp nhận & Cô lập lỗi (Kiểm định đầu vào)",
    role: "Chuẩn hóa CSV đa kênh",
    detail:
      "Kiểm định cấu trúc cho từng nguồn dữ liệu (Phiếu hỗ trợ, Email, Khảo sát, Ghi chú dịch vụ). Bản ghi thiếu trường bắt buộc được đưa vào Khu cách ly để không làm sai lệch thống kê; 100% văn bản gốc được giữ nguyên không cắt xén.",
    guard: "Kiểm soát đầu vào",
  },
  {
    code: "TẦNG 02",
    name: "Phân loại Ngôn ngữ Việt (Đa khía cạnh)",
    role: "Chủ đề & Cảm xúc",
    detail:
      "Kết hợp bộ quy tắc nghiệp vụ công nghiệp Việt Nam và mô hình ngôn ngữ có kiểm soát để tách đồng thời nhiều chủ đề trong một câu phản hồi, trích xuất đoạn văn bản minh chứng và gắn cờ ưu tiên sự cố an toàn.",
    guard: "Nhận diện đa khía cạnh",
  },
  {
    code: "TẦNG 03",
    name: "Đo lường Xác định (Kho dữ liệu chuẩn)",
    role: "Cơ sở dữ liệu nội bộ",
    detail:
      "Tách bạch 3 đơn vị đếm độc lập: Phản hồi, Vụ việc và Khách hàng. Chỉ số hài lòng khảo sát (NPS) được tính trực tiếp từ điểm đánh giá, tuyệt đối không suy diễn từ cảm xúc văn bản.",
    guard: "Đếm tách bạch 3 cấp",
  },
  {
    code: "TẦNG 04",
    name: "Dẫn chứng & Báo cáo điều hành",
    role: "Bằng chứng nguồn & Xuất tệp",
    detail:
      "Mỗi con số trên bảng điều khiển, báo cáo điều hành và câu trả lời của Trợ lý AI đều liên kết trực tiếp tới mã bản ghi gốc. Hỗ trợ quy trình phê duyệt báo cáo và sổ theo dõi hành động nội bộ.",
    guard: "Truy vết nguyên văn",
  },
  {
    code: "TẦNG 05",
    name: "Kiểm duyệt Nhân sự & Phân quyền",
    role: "Kiểm duyệt & Kiểm soát truy cập",
    detail:
      "Nhân viên duyệt, sửa hoặc từ chối kết quả phân loại kèm lý do bắt buộc. Chặn tự động huấn luyện lại mù, lưu nhật ký kiểm toán và kiểm soát quyền truy cập theo 3 vai trò.",
    guard: "Kiểm duyệt & Phân quyền",
  },
];

export function PlatformPage({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: {
  onNavigate: (r: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}) {
  const [selectedLayer, setSelectedLayer] = useState(0);
  const current = LAYERS[selectedLayer];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#040406] text-zinc-100">
      <PublicHeader
        active="platform"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6"
      >
        {/* Page Hero */}
        <div className="grid grid-cols-1 items-center gap-8 border-b border-white/10 pb-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              Nền tảng · Kiến trúc 5 tầng xác định
            </div>
            <h1 className="mt-3 max-w-2xl text-balance font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
              Tách biệt AI ngữ nghĩa khỏi lớp đếm số liệu
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Nền tảng Song Nhật VoC được thiết kế để AI chỉ làm nhiệm vụ đọc hiểu tiếng Việt và gợi ý minh chứng,
              còn toàn bộ thống kê vận hành đều được tính xác định từ cơ sở dữ liệu.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Vào hệ thống <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate("features")}
                className="cursor-pointer rounded-xl border border-white/20 px-5 py-3 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:bg-white/5 hover:text-white"
              >
                Xem Tính năng chi tiết
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#070B09] p-5 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between font-mono text-xs text-zinc-400">
              <span>LUỒNG DỮ LIỆU 5 TẦNG</span>
              <span className="text-emerald-400">SONG NHẬT VOC</span>
            </div>
            <div className="space-y-2 rounded-xl border border-white/10 bg-[#040706] p-3.5">
              {[
                ["Tầng 1", "Tiếp nhận & Kiểm định CSV", "Khu cách ly lỗi"],
                ["Tầng 2", "Phân loại đa khía cạnh tiếng Việt", "Trích dẫn gốc"],
                ["Tầng 3", "Đếm số liệu từ cơ sở dữ liệu", "Phản hồi · Vụ việc · Khách hàng"],
                ["Tầng 4", "Trợ lý AI & Báo cáo điều hành", "Không tự cộng trừ"],
                ["Tầng 5", "Kiểm duyệt nhân sự & Phân quyền", "Lưu vết kiểm toán"],
              ].map(([layer, title, tag]) => (
                <div
                  key={layer}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-emerald-400">{layer}</span>
                    <span className="text-zinc-200">{title}</span>
                  </div>
                  <span className="text-xs text-zinc-400">{tag}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive 5-Layer Explorer */}
        <section className="py-12">
          <div className="mb-6 flex items-center gap-2 font-mono text-xs text-emerald-400">
            <Layers className="h-4 w-4" /> CHỌN TỪNG TẦNG ĐỂ XEM CHI TIẾT NGHIỆP VỤ
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-5">
              {LAYERS.map((l, idx) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setSelectedLayer(idx)}
                  className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition ${
                    selectedLayer === idx
                      ? "border-emerald-400/60 bg-emerald-500/10"
                      : "border-white/10 bg-[#070B09] hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className={selectedLayer === idx ? "text-emerald-400" : "text-zinc-400"}>{l.code}</span>
                    <span className="text-zinc-500">{l.guard}</span>
                  </div>
                  <div className="mt-1 font-display text-sm font-bold text-white">{l.name}</div>
                </button>
              ))}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#070B09] p-6 sm:p-8 lg:col-span-7">
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-xs">
                  <span className="text-emerald-400">
                    {current.code} · {current.role}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-zinc-300">
                    {current.guard}
                  </span>
                </div>
                <h2 className="mt-5 font-display text-2xl font-bold text-white">{current.name}</h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">{current.detail}</p>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-2">
                <div className="flex items-start gap-2 text-xs text-zinc-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Không gộp nhầm đơn vị đếm giữa Phản hồi, Vụ việc và Khách hàng.</span>
                </div>
                <div className="flex items-start gap-2 text-xs text-zinc-300">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Mọi thay đổi nhãn đều yêu cầu lý do và lưu vết kiểm toán.</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </motion.main>

      <PublicFooter
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
