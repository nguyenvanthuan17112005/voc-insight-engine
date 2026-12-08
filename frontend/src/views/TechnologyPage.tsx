import React from "react";
import { motion } from "motion/react";
import { Cpu, Database, Lock, Sparkles } from "lucide-react";
import * as songnhatPipeline from "@/components/landing/songnhatPipelineAscii";
import * as circuitTrace from "ascii-magic-art/pieces/circuit-trace.js";
import { AsciiMagicPlayer } from "@/components/landing/AsciiMagicPlayer";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

export function TechnologyPage({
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
        active="technology"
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
        <div className="border-b border-white/10 pb-10">
          <div className="font-mono text-xs uppercase tracking-widest text-emerald-400">
            Công nghệ · Kiến trúc nội bộ
          </div>
          <h1 className="mt-3 max-w-3xl text-balance font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
            Hạ tầng tách lớp ổn định, không khóa chặt vào API trả phí
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Hệ thống kết hợp máy chủ HTTP Python chuẩn (stdlib), lõi dữ liệu xác định SQLite và lớp phân loại tiếng Việt
            có kiểm soát giúp vận hành gọn nhẹ, minh bạch và dễ kiểm toán.
          </p>
        </div>

        {/* Stack Breakdown + Live Topology */}
        <section className="grid grid-cols-1 gap-8 border-b border-white/10 py-12 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {[
              {
                icon: <Cpu className="h-4 w-4 text-emerald-400" />,
                title: "Máy chủ Python chuẩn (stdlib)",
                sub: "Cổng API & Xác thực nội bộ (không phụ thuộc thư viện nặng)",
                desc: "Phục vụ giao diện web, truy vấn cơ sở dữ liệu trực tiếp và kiểm soát phân quyền 3 vai trò phía máy chủ.",
              },
              {
                icon: <Database className="h-4 w-4 text-blue-400" />,
                title: "Cơ sở dữ liệu SQLite",
                sub: "Lưu trữ gọn nhẹ tại chỗ (Phản hồi, Nhãn & Nhật ký)",
                desc: "Lưu trữ toàn bộ phản hồi đã chuẩn hóa, lịch sử duyệt nhãn và dấu vết kiểm toán không thể sửa xóa.",
              },
              {
                icon: <Sparkles className="h-4 w-4 text-amber-400" />,
                title: "Phân loại tiếng Việt có kiểm soát",
                sub: "Vận hành nội bộ & Tùy chọn AI mở rộng",
                desc: "Phân tích theo bộ chủ đề 6 nhóm đã phê duyệt với từ điển nghiệp vụ; có thể bật thêm bộ máy AI có rào chắn khi cần.",
              },
              {
                icon: <Lock className="h-4 w-4 text-zinc-200" />,
                title: "React 19 + TypeScript + ECharts",
                sub: "Giao diện tách biệt qua /api/*",
                desc: "Sẵn sàng để nâng cấp hoặc thay thế từng mô-đun phân tích mà không phải viết lại giao diện.",
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-white/10 bg-[#070B09] p-4">
                <div className="flex items-center gap-2 font-mono text-xs text-white">
                  {item.icon}
                  <span className="font-bold">{item.title}</span>
                </div>
                <div className="mt-1 font-mono text-xs text-emerald-400">{item.sub}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-5 lg:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-[#070B09] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-zinc-400">
                <span>LUỒNG XỬ LÝ NỘI BỘ</span>
                <span className="text-emerald-400">CSV → Kiểm định → Phân loại có kiểm soát → SQLite → Giao diện</span>
              </div>
              <div className="flex justify-center rounded-xl border border-white/10 bg-[#040706] p-4">
                <AsciiMagicPlayer piece={songnhatPipeline} look="ascii" fontSize={10} />
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#070B09] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-zinc-400">
                <span>CHU TRÌNH KIỂM ĐỊNH &amp; LƯU VẾT</span>
                <span className="text-emerald-400">KHÔNG TỰ HUẤN LUYỆN LẠI</span>
              </div>
              <div className="flex justify-center rounded-xl border border-white/10 bg-[#040706] p-4">
                <AsciiMagicPlayer piece={circuitTrace} look="dither" fontSize={10} />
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
