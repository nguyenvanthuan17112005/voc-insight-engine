import React, { useEffect, useState } from "react";
import Lenis from "lenis";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Database,
  FileCheck2,
  Lock,
  Menu,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import {
  AsciiHeroCanvas,
  type RenderMode,
} from "@/components/landing/AsciiHeroCanvas";
import { AsciiMagicPlayer } from "@/components/landing/AsciiMagicPlayer";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";
import * as networkTopology from "ascii-magic-art/pieces/network-topology.js";

const WORKFLOW_STAGES = [
  {
    step: "01",
    code: "BƯỚC 01 // TIẾP NHẬN & LÀM SẠCH",
    title: "Chuẩn hóa phản hồi đa kênh từ CSV",
    summary:
      "Hệ thống kiểm tra cấu trúc file phản hồi từ ticket hỗ trợ, email, khảo sát và ghi chú kỹ thuật. Dòng lỗi được tách riêng để xử lý, giữ nguyên 100% nội dung gốc.",
    visualType: "intake" as const,
  },
  {
    step: "02",
    code: "BƯỚC 02 // PHÂN TÍCH NGÔN NGỮ VIỆT",
    title: "Tách đa khía cạnh & Cảm xúc (ABSA)",
    summary:
      "Nhận diện đồng thời nhiều chủ đề trong một câu phản hồi tiếng Việt, gắn nhãn cảm xúc cho từng khía cạnh và phát hiện từ khóa sự cố an toàn.",
    visualType: "nlp" as const,
  },
  {
    step: "03",
    code: "BƯỚC 03 // THỐNG KÊ XÁC ĐỊNH",
    title: "Tách biệt Mục phản hồi, Vụ việc & Khách hàng",
    summary:
      "Không gộp nhầm số lượng phản hồi với số vụ việc hay số doanh nghiệp. Chỉ số hài lòng NPS được tính thuần túy từ điểm khảo sát.",
    visualType: "counting" as const,
  },
  {
    step: "04",
    code: "BƯỚC 04 // DẪN CHỨNG NGUỒN",
    title: "Neo mọi con số về nguyên văn phản hồi",
    summary:
      "Nhân viên bấm vào bất kỳ chủ đề hoặc trích dẫn nào để mở ngay nguyên văn phản hồi gốc và đoạn văn bản được tô sáng.",
    visualType: "evidence" as const,
  },
  {
    step: "05",
    code: "BƯỚC 05 // KIỂM DUYỆT NHÂN SỰ",
    title: "Duyệt nhãn & Lưu vết kiểm toán (HITL)",
    summary:
      "Chuyên viên VoC xác nhận, chỉnh sửa hoặc từ chối kết quả AI kèm lý do bắt buộc. Mọi thay đổi được lưu lịch sử minh bạch.",
    visualType: "hitl" as const,
  },
];

const VOC_THEME_DEMO = [
  { name: "Chất lượng & Vận hành thiết bị", total: 537, neg: 112, pct: 60 },
  { name: "Hỗ trợ kỹ thuật & Bảo hành", total: 530, neg: 38, pct: 59 },
  { name: "Tiến độ giao hàng & Cung ứng", total: 392, neg: 124, pct: 44 },
  { name: "Thái độ & Quy trình CSKH", total: 319, neg: 81, pct: 36 },
  { name: "Báo giá & Thanh toán", total: 312, neg: 42, pct: 35 },
  { name: "An toàn & Sự cố nghiêm trọng", total: 96, neg: 91, pct: 11 },
];

const FAQS = [
  {
    q: "SongNhat VoC có phụ thuộc vào API AI trả phí bên ngoài không?",
    a: "Không. Toàn bộ quy trình phân loại tiếng Việt và trợ lý tìm kiếm vận hành trên hạ tầng nội bộ của doanh nghiệp, không bắt buộc kết nối API trả phí.",
  },
  {
    q: "Dữ liệu mới sau khi nhập CSV hoặc chỉnh sửa có cập nhật ngay không?",
    a: "Có. Ngay khi nhập CSV mới, duyệt nhãn hoặc xóa bản ghi, dữ liệu và chỉ mục tìm kiếm được đồng bộ tức thì mà không cần huấn luyện lại mô hình.",
  },
  {
    q: "Làm sao đảm bảo hệ thống không tự suy diễn số liệu?",
    a: "Mọi con số thống kê được tính trực tiếp từ cơ sở dữ liệu. Khi câu hỏi mơ hồ, trợ lý sẽ chủ động hỏi lại để làm rõ thay vì tự đoán.",
  },
];

export function LandingPage({
  onNavigate,
  onEnterWorkspace,
  onOpenLogin,
}: {
  onNavigate: (route: PublicRoute) => void;
  onEnterWorkspace: () => void;
  onOpenLogin: () => void;
}) {
  const [mode, setMode] = useState<RenderMode>("ascii");
  const [activeStage, setActiveStage] = useState(1);
  const [showcaseTab, setShowcaseTab] = useState<"dashboard" | "explorer" | "review">("dashboard");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Lenis smooth scroll strictly scoped to Landing Page & disabled on prefers-reduced-motion
  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const lenis = new Lenis({ duration: 1.05, smoothWheel: true });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  const currentStage = WORKFLOW_STAGES[activeStage];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#040406] text-zinc-100 selection:bg-emerald-400 selection:text-black">
      <PublicHeader
        active="landing"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main id="top" className="mx-auto max-w-[1320px] px-4 pt-6 pb-16 sm:px-6">
        {/* 2. CINEMATIC HERO WITH REAL INDUSTRIAL PHOTO <-> ASCII/DITHER SLIDER */}
        <AsciiHeroCanvas mode={mode} onChangeMode={setMode} />

        <div className="mt-10 grid grid-cols-1 items-end gap-8 border-b border-white/10 pb-14 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-emerald-400">
              SongNhat Voice of Customer Intelligence
            </div>
            <h1 className="font-display text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-[48px]">
              Biến phản hồi khách hàng
              <br />
              thành{" "}
              <span className="inline-block sm:whitespace-nowrap font-display font-bold text-emerald-400">
                {"{ Trí tuệ Khách hàng }"}
              </span>
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Nền tảng Voice of Customer Intelligence dành cho doanh nghiệp B2B tại Việt Nam. Tổng hợp ticket, email,
              khảo sát và ghi chú hiện trường; phân tách chủ đề, cảm xúc đa khía cạnh và neo mọi số liệu về nguyên văn
              gốc.
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 lg:col-span-4 lg:items-end">
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 border border-white bg-white px-6 py-3.5 font-mono text-xs font-bold uppercase tracking-wider text-black transition hover:border-emerald-400 hover:bg-emerald-400 sm:w-auto"
            >
              Mở Intelligence Workspace <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 border border-white/20 px-6 py-3 font-mono text-xs uppercase tracking-wider text-zinc-200 transition hover:border-white hover:text-white sm:w-auto"
            >
              Đăng nhập theo vai trò nhân sự
            </button>
          </div>
        </div>

        {/* 3. PRODUCT INTRODUCTION */}
        <motion.section
          id="intro"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="border-b border-white/10 py-12"
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="font-mono text-xs tracking-widest text-emerald-400">/01 BẢN CHẤT SẢN PHẨM</div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Hiểu đúng tiếng nói khách hàng từ dữ liệu văn bản đa kênh
              </h2>
            </div>
            <div className="space-y-4 text-sm leading-relaxed text-zinc-300 lg:col-span-7">
              <p>
                Mỗi ngày doanh nghiệp tiếp nhận hàng trăm phản hồi dạng văn bản qua ticket hỗ trợ, email, biểu mẫu khảo
                sát và ghi chú chăm sóc khách hàng. Một phản hồi thường chứa nhiều ý kiến đan xen về chất lượng, hỗ trợ
                kỹ thuật và tiến độ giao hàng.
              </p>
              <p>
                SongNhat AI-12 chuyển hóa luồng văn bản rời rạc đó thành bản đồ chủ đề, cảm xúc và cảnh báo ưu tiên có
                thể kiểm chứng ngược về từng hồ sơ khách hàng — hoàn toàn không ghi âm hay nhận dạng giọng nói.
              </p>
              <div className="pt-1">
                <div className="mb-2 font-mono text-[10.5px] uppercase tracking-widest text-zinc-400">
                  DỮ LIỆU MINH HỌA (PILOT DEMO DATASET)
                </div>
                <div className="grid grid-cols-2 gap-3 font-mono sm:grid-cols-4">
                  {[
                    ["891", "Mục phản hồi hợp lệ"],
                    ["297", "Vụ việc độc lập"],
                    ["35", "Khách hàng B2B"],
                    ["96", "Cảnh báo ưu tiên"],
                  ].map(([val, lbl]) => (
                    <div key={lbl} className="border border-white/15 bg-[#07070A] p-3">
                      <div className="font-display text-2xl font-bold text-white">{val}</div>
                      <div className="mt-1 text-[11px] text-zinc-300">{lbl}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* 4. INTERACTIVE AI WORKFLOW (Visual Vietnamese Classification, not raw JSON) */}
        <motion.section
          id="workflow"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="border-b border-white/10 py-12"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs tracking-widest text-emerald-400">/02 QUY TRÌNH PHÂN LOẠI TRỰC QUAN</div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Một phản hồi tiếng Việt được xử lý như thế nào?
              </h2>
            </div>
            <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
              CHỌN TỪNG BƯỚC ĐỂ XEM MINH HỌA
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-5">
              {WORKFLOW_STAGES.map((st, idx) => {
                const active = activeStage === idx;
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => setActiveStage(idx)}
                    className={`w-full cursor-pointer border p-3.5 text-left transition ${
                      active
                        ? "border-emerald-400 bg-[#0B0E11]"
                        : "border-white/12 bg-[#060608] hover:border-white/35"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className={active ? "text-emerald-400" : "text-zinc-400"}>{st.code}</span>
                      <span className="text-zinc-500">{st.step}</span>
                    </div>
                    <div className="mt-1 font-display text-sm font-bold text-white">{st.title}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col justify-between border border-white/15 bg-[#060608] p-6 lg:col-span-7">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStage.step}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-xs">
                    <span className="text-emerald-400">{currentStage.code}</span>
                    <span className="text-zinc-400">BƯỚC {currentStage.step} / 05</span>
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-bold text-white">{currentStage.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{currentStage.summary}</p>
                  </div>

                  {/* Visual Stage Illustration (No raw JSON dumps) */}
                  <div className="border border-white/15 bg-[#040406] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-400">
                      <span>MẪU MINH HỌA // REC_SN_0842 · ABB-ACS580</span>
                      <span className="border border-emerald-500/40 px-2 py-0.5 text-emerald-400">Dữ liệu demo</span>
                    </div>

                    {currentStage.visualType === "intake" && (
                      <div className="space-y-3 text-xs">
                        <div className="grid grid-cols-3 gap-2 font-mono">
                          <div className="border border-white/10 bg-[#09090D] p-2">
                            <div className="text-[10px] text-zinc-400">KÊNH</div>
                            <div className="mt-0.5 font-semibold text-white">Service Ticket</div>
                          </div>
                          <div className="border border-white/10 bg-[#09090D] p-2">
                            <div className="text-[10px] text-zinc-400">KHÁCH HÀNG</div>
                            <div className="mt-0.5 font-semibold text-white">Thép Bình Dương</div>
                          </div>
                          <div className="border border-emerald-500/30 bg-emerald-950/30 p-2">
                            <div className="text-[10px] text-emerald-300">TRẠNG THÁI</div>
                            <div className="mt-0.5 font-semibold text-emerald-400">Hợp lệ (Accepted)</div>
                          </div>
                        </div>
                        <p className="border-l-2 border-white/25 pl-3 leading-relaxed text-zinc-200">
                          &ldquo;Biến tần ABB-ACS580 báo lỗi quá nhiệt và dừng dây chuyền, kỹ thuật hỗ trợ xử lý trong
                          4h nhưng giao linh kiện thay thế hơi chậm.&rdquo;
                        </p>
                      </div>
                    )}

                    {currentStage.visualType === "nlp" && (
                      <div className="space-y-3 text-xs">
                        <p className="leading-relaxed text-zinc-200">
                          &ldquo;Biến tần ABB-ACS580{" "}
                          <span className="border-b border-red-400 bg-red-500/20 px-1 text-red-200">
                            báo lỗi quá nhiệt và dừng dây chuyền
                          </span>
                          ,{" "}
                          <span className="border-b border-emerald-400 bg-emerald-500/20 px-1 text-emerald-200">
                            kỹ thuật hỗ trợ xử lý trong 4h
                          </span>{" "}
                          nhưng{" "}
                          <span className="border-b border-amber-400 bg-amber-500/20 px-1 text-amber-200">
                            giao linh kiện thay thế hơi chậm
                          </span>
                          .&rdquo;
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                          <span className="border border-red-500/50 bg-red-950/50 px-2.5 py-1 text-red-300">
                            ▲ ƯU TIÊN AN TOÀN: quá nhiệt · dừng dây chuyền
                          </span>
                          <span className="border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-emerald-300">
                            Hỗ trợ kỹ thuật: Tích cực
                          </span>
                          <span className="border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-amber-300">
                            Tiến độ giao hàng: Tiêu cực
                          </span>
                        </div>
                      </div>
                    )}

                    {currentStage.visualType === "counting" && (
                      <div className="grid grid-cols-1 gap-3 font-mono text-xs sm:grid-cols-3">
                        <div className="border border-white/15 bg-[#09090D] p-3">
                          <div className="text-[10px] text-zinc-400">ĐƠN VỊ MỤC (ITEM)</div>
                          <div className="mt-1 text-lg font-bold text-white">1 mục phản hồi</div>
                          <div className="mt-0.5 text-[11px] text-zinc-400">Chứa 3 khía cạnh</div>
                        </div>
                        <div className="border border-white/15 bg-[#09090D] p-3">
                          <div className="text-[10px] text-zinc-400">ĐƠN VỊ VỤ VIỆC (CASE)</div>
                          <div className="mt-1 text-lg font-bold text-white">1 vụ việc độc lập</div>
                          <div className="mt-0.5 text-[11px] text-zinc-400">Không gộp sai</div>
                        </div>
                        <div className="border border-white/15 bg-[#09090D] p-3">
                          <div className="text-[10px] text-zinc-400">KHẢO SÁT NPS</div>
                          <div className="mt-1 text-lg font-bold text-emerald-400">Chỉ tính từ Rating</div>
                          <div className="mt-0.5 text-[11px] text-zinc-400">Không suy từ cảm xúc</div>
                        </div>
                      </div>
                    )}

                    {currentStage.visualType === "evidence" && (
                      <div className="space-y-2.5 text-xs">
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="text-emerald-400">EVIDENCE DRAWER // REC_SN_0842</span>
                          <span className="text-zinc-400">Độ khớp nguyên văn: 100%</span>
                        </div>
                        <div className="border border-white/15 bg-[#09090D] p-3 leading-relaxed text-zinc-200">
                          Đoạn trích dẫn được tô sáng trực tiếp từ hồ sơ gốc, giúp trưởng bộ phận xác minh bối cảnh trước
                          khi lập hành động khắc phục nội bộ.
                        </div>
                      </div>
                    )}

                    {currentStage.visualType === "hitl" && (
                      <div className="space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 border border-white/15 bg-[#09090D] p-3">
                          <div>
                            <div className="font-semibold text-white">Người duyệt: VoC_Lead_SongNhat</div>
                            <div className="mt-0.5 text-zinc-400">
                              Quyết định: Phê duyệt nhãn An toàn &amp; Hỗ trợ kỹ thuật
                            </div>
                          </div>
                          <div className="flex gap-1.5 font-mono text-[11px]">
                            <span className="border border-emerald-400 bg-emerald-950/60 px-2.5 py-1 text-emerald-300">
                              ✓ ĐÃ DUYỆT
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.section>

        {/* 5. PLATFORM FEATURES (Real VoC Charts & Business Content) */}
        <motion.section
          id="features"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="border-b border-white/10 py-12"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs tracking-widest text-emerald-400">/03 NĂNG LỰC PHÂN TÍCH VOC</div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Từ dữ liệu phản hồi đến quyết định vận hành
              </h2>
            </div>
            <span className="font-mono text-[11px] text-zinc-400">BIỂU ĐỒ DỮ LIỆU DEMO (891 MỤC)</span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Real VoC Theme & Negative Breakdown Chart */}
            <div className="border border-white/15 bg-[#07070A] p-6 lg:col-span-7">
              <div className="flex items-center justify-between font-mono text-[11px] text-emerald-400">
                <span>01 // PHÂN BỐ CHỦ ĐỀ &amp; TỶ LỆ TIÊU CỰC</span>
                <ShieldAlert className="h-4 w-4 text-red-400" />
              </div>
              <h3 className="mt-2 font-display text-lg font-bold text-white">
                Nhận diện điểm nghẽn theo từng nhóm nghiệp vụ
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                Biểu đồ minh họa tỷ lệ xuất hiện của 6 nhóm chủ đề và phần phản hồi tiêu cực cần ưu tiên xử lý trên tập
                dữ liệu mẫu.
              </p>

              <div className="mt-5 space-y-3">
                {VOC_THEME_DEMO.map((t) => (
                  <div key={t.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">{t.name}</span>
                      <span className="font-mono text-[11px] text-zinc-300">
                        {t.total} mục · <span className="text-red-400">{t.neg} tiêu cực</span>
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden border border-white/10 bg-[#040406]">
                      <div style={{ width: `${t.pct}%` }} className="bg-emerald-500/80" />
                      <div
                        style={{ width: `${Math.round((t.neg / t.total) * t.pct)}%` }}
                        className="bg-red-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Balanced Evidence Grounding + Key Capabilities (No dead whitespace) */}
            <div className="flex flex-col justify-between gap-4 border border-white/15 bg-[#07070A] p-6 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between font-mono text-[11px] text-blue-400">
                  <span>02 // MINH CHỨNG NGUỒN (INS-02)</span>
                  <FileCheck2 className="h-4 w-4" />
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-white">
                  Mọi báo cáo đều kiểm chứng được
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                  Bấm vào bất kỳ con số nào để xem nguyên văn phản hồi khách hàng, mã thiết bị và lịch sử nhân viên đã
                  duyệt.
                </p>
              </div>

              <div className="space-y-2 border border-white/10 bg-[#040406] p-3.5 font-mono text-[11px]">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>REC_CORR_00001</span>
                  <span className="text-emerald-400">BALDOR-NEMA</span>
                </div>
                <p className="font-sans text-xs leading-relaxed text-zinc-200">
                  &ldquo;...đã gửi lịch giao hàng dự kiến{" "}
                  <span className="bg-emerald-500/20 px-1 text-emerald-300">đến kho Đồng Nai</span>.&rdquo;
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="border border-white/10 bg-[#040406] p-3">
                  <div className="font-mono text-[10.5px] text-amber-400">KIỂM DUYỆT HITL</div>
                  <div className="mt-1 text-xs font-semibold text-white">Bắt buộc lý do khi sửa</div>
                </div>
                <div className="border border-white/10 bg-[#040406] p-3">
                  <div className="font-mono text-[10.5px] text-emerald-400">BẢO MẬT RBAC</div>
                  <div className="mt-1 text-xs font-semibold text-white">Xác thực theo vai trò</div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* 6. PRODUCT INTERFACE SHOWCASE (Realistic Dashboard, Explorer, Staff Review Previews) */}
        <motion.section
          id="showcase"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="border-b border-white/10 py-12"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs tracking-widest text-emerald-400">/04 GIAO DIỆN LÀM VIỆC THỰC TẾ</div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Thiết kế tối ưu cho thao tác hằng ngày của nhân viên
              </h2>
            </div>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="cursor-pointer border border-emerald-400/60 px-4 py-2 font-mono text-xs text-emerald-400 transition hover:bg-emerald-400 hover:text-black"
            >
              Mở Workspace →
            </button>
          </div>

          <div className="border border-white/15 bg-[#060608] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
            {/* Authentic Workspace Application Window Frame */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0A0B0E] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                <span className="ml-2 font-mono text-[11px] text-zinc-400">
                  SongNhat VoC Workspace · Pilot Demo
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ["dashboard", "Dashboard Tổng quan"],
                    ["explorer", "Feedback Explorer"],
                    ["review", "Staff Review (HITL)"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setShowcaseTab(id)}
                    className={`cursor-pointer border px-3 py-1 font-mono text-[11px] transition ${
                      showcaseTab === id
                        ? "border-white bg-white font-semibold text-black"
                        : "border-white/15 text-zinc-300 hover:border-white/40 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Real Workspace Left Sidebar Mini-Preview */}
              <aside className="hidden border-r border-white/10 bg-[#08090C] p-3.5 font-mono text-[11px] lg:col-span-3 lg:block">
                <div className="mb-3 border-b border-white/10 pb-2.5 font-display text-xs font-bold tracking-wider text-white">
                  SONGNHAṬ VOC
                </div>
                <div className="space-y-1">
                  {[
                    ["01", "Overview", showcaseTab === "dashboard", null],
                    ["02", "Feedback Explorer", showcaseTab === "explorer", null],
                    ["03", "Themes & Sentiment", false, null],
                    ["04", "Staff Review (HITL)", showcaseTab === "review", "535"],
                    ["05", "Priority & Allegations", false, "96"],
                    ["06", "Intake & Quarantine", false, null],
                    ["07", "Reports & Export", false, null],
                    ["08", "AI Copilot Pro", false, null],
                  ].map(([num, label, active, badge]) => (
                    <div
                      key={num as string}
                      className={`flex items-center justify-between px-2.5 py-1.5 ${
                        active
                          ? "border border-emerald-400/60 bg-emerald-950/40 font-semibold text-emerald-300"
                          : "text-zinc-400"
                      }`}
                    >
                      <span>
                        <span className="mr-2 opacity-50">{num}</span>
                        {label}
                      </span>
                      {badge && (
                        <span className="border border-white/15 px-1.5 py-0.5 text-[9.5px] text-zinc-300">
                          {badge}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </aside>

              {/* Main Workspace Content Preview */}
              <div className="p-5 sm:p-6 lg:col-span-9">
              {showcaseTab === "dashboard" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-emerald-400">MÀN HÌNH OVERVIEW // DỮ LIỆU DEMO</span>
                    <span className="font-mono text-zinc-400">BATCH_20261126_B2B_GEN</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                      ["Mục hợp lệ", "891", "text-white"],
                      ["Vụ việc", "297", "text-white"],
                      ["Khách hàng B2B", "35", "text-white"],
                      ["Chờ kiểm duyệt", "535", "text-amber-400"],
                      ["Cảnh báo an toàn", "96", "text-red-400"],
                    ].map(([k, v, cls]) => (
                      <div key={k} className="border border-white/15 bg-[#040406] p-3">
                        <div className="font-mono text-[10px] uppercase text-zinc-400">{k}</div>
                        <div className={`mt-1 font-display text-2xl font-bold ${cls}`}>{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="border border-white/10 bg-[#040406] p-4">
                      <div className="font-mono text-[11px] text-zinc-300">PHÂN BỐ KÊNH TIẾP NHẬN</div>
                      <div className="mt-3 flex h-24 items-end gap-3">
                        {[
                          ["Email", 95, "299"],
                          ["Survey", 94, "298"],
                          ["Service", 36, "104"],
                          ["Portal", 33, "98"],
                          ["Ticket", 30, "92"],
                        ].map(([ch, h, cnt]) => (
                          <div key={ch as string} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                            <span className="font-mono text-[10px] text-zinc-400">{cnt}</span>
                            <div style={{ height: `${Math.round((h as number) * 0.68)}px` }} className="w-full bg-emerald-500/85" />
                            <span className="font-mono text-[10px] text-zinc-300">{ch}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#040406] p-4">
                      <div className="font-mono text-[11px] text-zinc-300">SURVEY NPS &amp; ĐÁNH GIÁ</div>
                      <div className="mt-3 flex items-baseline gap-3">
                        <span className="font-display text-3xl font-bold text-white">-5.8</span>
                        <span className="font-mono text-xs text-zinc-400">(276 phản hồi có điểm rating)</span>
                      </div>
                      <p className="mt-2 text-xs text-zinc-300">
                        Tính trực tiếp từ cột điểm khảo sát, không quy đổi cảm tính từ văn bản.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {showcaseTab === "explorer" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-emerald-400">FEEDBACK EXPLORER // TRA CỨU NGUYÊN VĂN</span>
                    <span className="font-mono text-zinc-400">Bấm bản ghi để mở Evidence Drawer</span>
                  </div>
                  <div className="divide-y divide-white/10 border border-white/15 bg-[#040406] text-xs">
                    {[
                      [
                        "REC_CORR_00001",
                        "BALDOR-NEMA",
                        "Email",
                        "Tiến độ giao hàng",
                        "neutral",
                        "Đã gửi lịch giao hàng dự kiến đến kho Đồng Nai.",
                      ],
                      [
                        "REC_SERV_00104",
                        "ABB-ACS580",
                        "Ticket",
                        "An toàn & Sự cố",
                        "negative",
                        "Biến tần báo lỗi quá nhiệt khi chạy tải cao tại xưởng.",
                      ],
                      [
                        "REC_CORR_00003",
                        "ABB-M2BAX",
                        "Email",
                        "Hỗ trợ kỹ thuật",
                        "positive",
                        "Service SongNhat đã giúp cân chỉnh đồng tâm trục thành công.",
                      ],
                    ].map(([id, prod, ch, theme, sent, txt]) => (
                      <div key={id} className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-12 sm:items-center">
                        <span className="font-mono font-semibold text-emerald-400 sm:col-span-2">{id}</span>
                        <span className="font-mono text-zinc-300 sm:col-span-2">{prod} · {ch}</span>
                        <span className="text-zinc-200 sm:col-span-2">{theme}</span>
                        <span className="text-zinc-300 sm:col-span-5">&ldquo;{txt}&rdquo;</span>
                        <span
                          className={`font-mono text-[10.5px] uppercase sm:col-span-1 sm:text-right ${
                            sent === "negative"
                              ? "text-red-400"
                              : sent === "positive"
                              ? "text-emerald-400"
                              : "text-zinc-400"
                          }`}
                        >
                          {sent}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showcaseTab === "review" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-emerald-400">STAFF REVIEW (HITL) // HÀNG ĐỢI KIỂM DUYỆT</span>
                    <span className="font-mono text-amber-400">535 bản ghi chờ duyệt</span>
                  </div>
                  <div className="border border-white/15 bg-[#040406] p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-white">REC_SERV_00104 · ABB-ACS580</span>
                      <span className="border border-red-500/40 bg-red-950/50 px-2 py-0.5 font-mono text-[10.5px] text-red-300">
                        CẢNH BÁO AN TOÀN
                      </span>
                    </div>
                    <p className="mt-2.5 leading-relaxed text-zinc-200">
                      &ldquo;Biến tần ABB-ACS580 báo lỗi quá nhiệt khi chạy liên tục ca đêm, đề nghị kỹ thuật kiểm tra
                      quạt làm mát.&rdquo;
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 font-mono text-[11px]">
                      <span className="border border-emerald-400/60 bg-emerald-950/50 px-3 py-1.5 text-emerald-300">
                        ✓ Duyệt nhãn
                      </span>
                      <span className="border border-amber-400/50 px-3 py-1.5 text-amber-300">
                        ✎ Sửa chủ đề (kèm lý do)
                      </span>
                      <span className="border border-red-400/50 px-3 py-1.5 text-red-300">
                        ✕ Từ chối
                      </span>
                    </div>
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        </motion.section>

        {/* 7. TECHNOLOGY SECTION */}
        <motion.section
          id="technology"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="border-b border-white/10 py-12"
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="font-mono text-xs tracking-widest text-emerald-400">/05 KIẾN TRÚC NỘI BỘ</div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Hiệu năng cao &amp; Không phụ thuộc bên thứ ba
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                Kiến trúc tách lớp rõ ràng giữa giao diện React, cổng API Rust tốc độ cao, cơ sở dữ liệu PostgreSQL và
                lõi phân tích Python nội bộ.
              </p>

              <div className="mt-5 space-y-2.5 font-mono text-xs">
                <div className="flex items-center gap-3 border border-white/10 bg-[#08080C] px-3.5 py-2.5">
                  <Cpu className="h-4 w-4 text-emerald-400" />
                  <span className="text-white">Rust Axum</span>
                  <span className="ml-auto text-zinc-400">API &amp; Kiểm soát phân quyền</span>
                </div>
                <div className="flex items-center gap-3 border border-white/10 bg-[#08080C] px-3.5 py-2.5">
                  <Database className="h-4 w-4 text-blue-400" />
                  <span className="text-white">PostgreSQL 16</span>
                  <span className="ml-auto text-zinc-400">Lưu trữ &amp; Tìm kiếm ngữ nghĩa</span>
                </div>
                <div className="flex items-center gap-3 border border-white/10 bg-[#08080C] px-3.5 py-2.5">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  <span className="text-white">Python AI Core</span>
                  <span className="ml-auto text-zinc-400">Phân loại tiếng Việt &amp; Copilot</span>
                </div>
              </div>
            </div>

            <div className="border border-white/15 bg-[#060608] p-5 font-mono text-xs lg:col-span-7">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 text-[11px] text-zinc-400">
                <span>TOPOLOGY // LUỒNG DỮ LIỆU NỘI BỘ</span>
                <span className="text-emerald-400">LOCAL-FIRST</span>
              </div>
              <div className="my-3 flex justify-center border border-white/10 bg-[#040406] p-3">
                <AsciiMagicPlayer piece={networkTopology} look="ascii" fontSize={10} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-zinc-300">
                <span>DOCKER COMPOSE</span>
                <span>KHÔNG CẦN API TRẢ PHÍ</span>
                <span className="text-emerald-400">TÔN TRỌNG REDUCED MOTION</span>
              </div>
            </div>
          </div>
        </motion.section>

        {/* 8. SIGN-IN CTA & FAQ */}
        <section id="access" className="py-12">
          <div className="mb-10 border border-emerald-400/45 bg-[#080B0E] p-7 sm:p-9">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <div className="font-mono text-xs uppercase tracking-widest text-emerald-400">
                  /06 TRUY CẬP HỆ THỐNG
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                  Đăng nhập để làm việc trên dữ liệu SongNhat
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-300">
                  Hệ thống yêu cầu xác thực vai trò (Admin, Staff Reviewer hoặc Viewer) trước khi truy cập vào
                  Intelligence Workspace nhằm bảo vệ dữ liệu khách hàng B2B.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="cursor-pointer border border-white bg-white px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-black transition hover:border-emerald-400 hover:bg-emerald-400"
                >
                  Đăng nhập ngay
                </button>
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="cursor-pointer border border-white/25 px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-white transition hover:border-emerald-400 hover:text-emerald-300"
                >
                  Vào Workspace →
                </button>
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/10 border border-white/15 bg-[#07070A]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-white/[0.03]"
                  >
                    <span className="font-display text-sm font-semibold text-white">{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-zinc-300 transition-transform ${
                        isOpen ? "rotate-180 text-emerald-400" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-white/5 px-5 py-4 text-xs leading-relaxed text-zinc-300">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <PublicFooter
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
