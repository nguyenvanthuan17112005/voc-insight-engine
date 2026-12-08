import React from "react";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, Shield } from "lucide-react";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const BOUNDARIES = [
  ["Giới hạn 1", "Không xử lý âm thanh/cuộc gọi trực tiếp ngoài các tệp CSV đã kiểm định."],
  ["Giới hạn 2", "Không tự động gửi tin nhắn hoặc phản hồi ra bên ngoài tới khách hàng."],
  ["Giới hạn 3", "Không tự động ghi ngược vào hệ thống bán hàng; chỉ quản lý Sổ theo dõi hành động khắc phục nội bộ."],
  ["Giới hạn 4", "Chỉ ghi nhận chủ đề và phản ánh được nêu, không tự kết luận nguyên nhân gốc."],
  ["Giới hạn 5", "Không đưa ra tư vấn kỹ thuật thiết bị tự động thay kỹ sư."],
  ["Giới hạn 6", "Không dùng cảm xúc phản hồi để chấm điểm KPI cá nhân nhân viên."],
];

export function AboutPage({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: {
  onNavigate: (r: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}) {
  return (
    <div className="min-h-screen overflow-x-hidden bg-[#040406] text-zinc-100">
      <PublicHeader
        active="about"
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
        <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              Giới thiệu · Song Nhật Việt Nam
            </div>
            <h1 className="mt-3 text-balance font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
              Trí tuệ Khách hàng minh bạch cho doanh nghiệp B2B Việt Nam
            </h1>
          </div>
          <div className="space-y-4 text-sm leading-relaxed text-zinc-300 lg:col-span-6">
            <p>
              SongNhat VoC Insight Engine (AI-12) được xây dựng để giải quyết bài toán thực tế của doanh nghiệp B2B:
              phản hồi khách hàng nằm rải rác ở nhiều kênh văn bản (ticket bảo hành, email trao đổi, khảo sát sau dịch
              vụ, ghi chú hiện trường) và cần được tổng hợp trung thực.
            </p>
            <p>
              Thay vì để AI tự tạo báo cáo thiếu căn cứ, SongNhat đặt con người ở trung tâm (Human-in-the-Loop), giữ
              nguyên dữ liệu gốc và đảm bảo mọi chỉ số đều kiểm chứng được.
            </p>
          </div>
        </div>

        {/* RFP Boundaries */}
        <section className="py-12">
          <div className="mb-6 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-emerald-400">
            <Shield className="h-4 w-4" /> Nguyên tắc Tuân thủ &amp; Giới hạn Phạm vi
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {BOUNDARIES.map(([code, text]) => (
              <div key={code} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-[#070B09] p-5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <div className="font-mono text-xs font-bold text-emerald-400">{code}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#070B09] p-6 sm:p-8">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Bắt đầu làm việc trên Hệ thống Song Nhật</h2>
            <p className="mt-1 text-sm text-zinc-300">
              Đăng nhập để xem Tổng quan, kiểm duyệt hàng đợi nhân sự hoặc thử nghiệm Trợ lý AI.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onOpenLogin}
              className="cursor-pointer rounded-xl border border-white/20 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-white/40 hover:bg-white/5 hover:text-white"
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              Vào hệ thống <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.main>

      <PublicFooter
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
