import React, { useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, Layers, ShieldCheck } from "lucide-react";
import * as dataFlow from "ascii-magic-art/pieces/data-flow.js";
import { AsciiMagicPlayer } from "@/components/landing/AsciiMagicPlayer";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const LAYERS = [
  {
    code: "L1",
    name: "Tiếp nhận & Cô lập lỗi (Controlled Intake)",
    role: "Chuẩn hóa CSV đa kênh",
    detail:
      "Kiểm định schema cho từng nguồn dữ liệu tĩnh (Ticket, Email, Survey, Field Note). Bản ghi thiếu trường bắt buộc được đưa vào Quarantine để không làm sai lệch thống kê; 100% văn bản gốc được giữ nguyên không cắt xén.",
    guard: "DAT-01 · DAT-05",
  },
  {
    code: "L2",
    name: "Phân loại Ngôn ngữ Việt (Hybrid NLP)",
    role: "Đa khía cạnh & Cảm xúc",
    detail:
      "Kết hợp từ điển nghiệp vụ công nghiệp Việt Nam và mô hình PhoBERT nội bộ để tách đồng thời nhiều chủ đề trong một câu phản hồi, trích xuất đoạn văn bản minh chứng và gắn cờ ưu tiên sự cố an toàn.",
    guard: "ANL-01 · ANL-05",
  },
  {
    code: "L3",
    name: "Đo lường Xác định (Deterministic Measurement)",
    role: "PostgreSQL & SQLite",
    detail:
      "Tách bạch 3 đơn vị đếm độc lập: Mục phản hồi (Item), Vụ việc (Case) và Khách hàng (Customer). Chỉ số Survey NPS được tính trực tiếp từ điểm rating, tuyệt đối không suy diễn từ cảm xúc văn bản.",
    guard: "DAT-06 · ANL-07",
  },
  {
    code: "L4",
    name: "Dẫn chứng & Báo cáo (Grounded Reporting)",
    role: "Evidence Drawer & Export",
    detail:
      "Mỗi con số trên dashboard, báo cáo điều hành và câu trả lời của Copilot đều liên kết trực tiếp tới record_id gốc. Hỗ trợ vòng đời phê duyệt báo cáo và sổ hành động khắc phục nội bộ.",
    guard: "INS-02 · INS-06",
  },
  {
    code: "L5",
    name: "Kiểm duyệt Nhân sự & Phân quyền (Governance)",
    role: "HITL & RBAC",
    detail:
      "Nhân viên duyệt, sửa hoặc từ chối kết quả phân loại kèm lý do bắt buộc. Chặn tự động huấn luyện lại mù, lưu nhật ký kiểm toán và kiểm soát quyền truy cập theo vai trò.",
    guard: "INS-08 · SEC",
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
              Platform · Kiến trúc 5 Tầng Xác định
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
              Tách biệt AI ngữ nghĩa
              <br />
              khỏi lớp đếm số liệu
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Nền tảng SongNhat AI-12 được thiết kế để AI chỉ làm nhiệm vụ đọc hiểu tiếng Việt và gợi ý minh chứng,
              còn toàn bộ thống kê vận hành đều được tính xác định từ cơ sở dữ liệu.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="inline-flex cursor-pointer items-center gap-2 border border-white bg-white px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-black transition hover:border-emerald-400 hover:bg-emerald-400"
              >
                Trải nghiệm trong Workspace <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate("features")}
                className="cursor-pointer border border-white/20 px-5 py-3 font-mono text-xs uppercase tracking-wider text-zinc-200 transition hover:border-white hover:text-white"
              >
                Xem Tính năng chi tiết
              </button>
            </div>
          </div>

          <div className="border border-white/15 bg-[#060608] p-4 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between font-mono text-[10.5px] text-zinc-400">
              <span>LUỒNG DỮ LIỆU 5 TẦNG</span>
              <span className="text-emerald-400">ASCII-MAGIC-ART</span>
            </div>
            <div className="flex justify-center border border-white/10 bg-[#040406] p-3">
              <AsciiMagicPlayer piece={dataFlow} look="ascii" fontSize={10} />
            </div>
          </div>
        </div>

        {/* Interactive 5-Layer Explorer */}
        <section className="py-12">
          <div className="mb-6 flex items-center gap-2 font-mono text-xs text-emerald-400">
            <Layers className="h-4 w-4" /> CHỌN TỪNG TẦNG ĐỂ XEM CHI TIẾT NGHIỆP VỤ
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-5">
              {LAYERS.map((l, idx) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setSelectedLayer(idx)}
                  className={`w-full cursor-pointer border p-4 text-left transition ${
                    selectedLayer === idx
                      ? "border-emerald-400 bg-[#0B0E11]"
                      : "border-white/10 bg-[#060608] hover:border-white/30"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className={selectedLayer === idx ? "text-emerald-400" : "text-zinc-400"}>{l.code}</span>
                    <span className="text-zinc-500">{l.guard}</span>
                  </div>
                  <div className="mt-1 font-display text-sm font-bold text-white">{l.name}</div>
                </button>
              ))}
            </div>

            <div className="flex flex-col justify-between border border-white/15 bg-[#07070A] p-6 sm:p-8 lg:col-span-7">
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-xs">
                  <span className="text-emerald-400">
                    {current.code} · {current.role}
                  </span>
                  <span className="border border-white/15 px-2 py-0.5 text-zinc-300">{current.guard}</span>
                </div>
                <h2 className="mt-5 font-display text-2xl font-bold text-white">{current.name}</h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">{current.detail}</p>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-2">
                <div className="flex items-start gap-2 text-xs text-zinc-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Không gộp nhầm đơn vị đếm giữa Item, Case và Customer.</span>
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
