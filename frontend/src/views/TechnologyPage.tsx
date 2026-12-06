import React from "react";
import { motion } from "motion/react";
import { Cpu, Database, Lock, Sparkles } from "lucide-react";
import * as networkTopology from "ascii-magic-art/pieces/network-topology.js";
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
            Technology · Kiến trúc Local-First
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
            Hạ tầng tách lớp ổn định,
            <br />
            không khóa chặt vào API trả phí
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Hệ thống kết hợp tốc độ và an toàn bộ nhớ của Rust Axum, độ tin cậy của PostgreSQL 16 và sức mạnh xử lý
            ngôn ngữ Việt của Python 5-Layer Core trên Docker Compose.
          </p>
        </div>

        {/* Stack Breakdown + Live Topology */}
        <section className="grid grid-cols-1 gap-8 border-b border-white/10 py-12 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {[
              {
                icon: <Cpu className="h-4 w-4 text-emerald-400" />,
                title: "Rust Axum + Tokio + SQLx",
                sub: "Cổng API & Xác thực HMAC-SHA256",
                desc: "Phục vụ giao diện tĩnh, truy vấn PostgreSQL xác định và kiểm soát phân quyền RBAC phía máy chủ.",
              },
              {
                icon: <Database className="h-4 w-4 text-blue-400" />,
                title: "PostgreSQL 16",
                sub: "Items, Labels, Audit & Vector Embeddings",
                desc: "Lưu trữ toàn bộ phản hồi, lịch sử duyệt nhãn và bảng item_embeddings (256 chiều) đồng bộ tức thì.",
              },
              {
                icon: <Sparkles className="h-4 w-4 text-amber-400" />,
                title: "Python 5-Layer + PhoBERT",
                sub: "Hybrid Classifier & Copilot Pro",
                desc: "Chạy cục bộ hoặc qua GPU Colab Pro tự huấn luyện, không phụ thuộc mô hình thương mại bên ngoài.",
              },
              {
                icon: <Lock className="h-4 w-4 text-zinc-200" />,
                title: "React 19 + TypeScript + ECharts",
                sub: "Frontend tách biệt qua /api/*",
                desc: "Sẵn sàng để thành viên khác nâng cấp hoặc thay thế AI Engine mà không phải viết lại giao diện.",
              },
            ].map((item) => (
              <div key={item.title} className="border border-white/15 bg-[#07070A] p-4">
                <div className="flex items-center gap-2 font-mono text-xs text-white">
                  {item.icon}
                  <span className="font-bold">{item.title}</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-emerald-400">{item.sub}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-5 lg:col-span-7">
            <div className="border border-white/15 bg-[#060608] p-5">
              <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-zinc-400">
                <span>NETWORK TOPOLOGY // NỘI BỘ</span>
                <span className="text-emerald-400">ASCII-MAGIC-ART</span>
              </div>
              <div className="flex justify-center border border-white/10 bg-[#040406] p-4">
                <AsciiMagicPlayer piece={networkTopology} look="ascii" fontSize={10} />
              </div>
            </div>

            <div className="border border-white/15 bg-[#060608] p-5">
              <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-zinc-400">
                <span>CIRCUIT TRACE // ĐỒNG BỘ EMBEDDINGS TỨC THÌ</span>
                <span className="text-emerald-400">ZERO RETRAIN</span>
              </div>
              <div className="flex justify-center border border-white/10 bg-[#040406] p-4">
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
