import React from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckSquare,
  FileSearch,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const FEATURE_BLOCKS = [
  {
    code: "ĐA KHÍA CẠNH · TIẾNG VIỆT",
    title: "Phân loại Cảm xúc Đa khía cạnh",
    desc: "Một phản hồi có thể đồng thời khen đội hỗ trợ kỹ thuật và phàn nàn tiến độ giao hàng. Hệ thống tách riêng từng khía cạnh thay vì gán một nhãn chung.",
    icon: <BarChart3 className="h-5 w-5 text-emerald-400" />,
    bullets: ["6 nhóm chủ đề công nghiệp B2B", "4 trạng thái: Tích cực, Tiêu cực, Trung tính, Hỗn hợp"],
  },
  {
    code: "AN TOÀN · ƯU TIÊN",
    title: "Radar Cảnh báo Sự cố Ưu tiên",
    desc: "Phát hiện tự động các từ khóa rủi ro cao như quá nhiệt, chập điện, rò rỉ dầu hoặc dừng dây chuyền để đưa lên hàng đầu cho đội kỹ thuật.",
    icon: <AlertTriangle className="h-5 w-5 text-red-400" />,
    bullets: ["Ưu tiên hiển thị trong Phản ánh ưu tiên", "Đưa lên đầu hàng đợi Kiểm duyệt"],
  },
  {
    code: "NGUYÊN VĂN · TRÍCH NGUỒN",
    title: "Ngăn bằng chứng dẫn chiếu nguồn",
    desc: "Bấm vào bất kỳ con số hay trích dẫn nào để mở nguyên văn phản hồi gốc, đoạn văn bản được tô sáng và thông tin vụ việc liên quan.",
    icon: <FileSearch className="h-5 w-5 text-blue-400" />,
    bullets: ["Không có số liệu mồ côi thiếu nguồn", "Sao chép nhanh mã bản ghi để xử lý nội bộ"],
  },
  {
    code: "KIỂM DUYỆT NHÂN SỰ",
    title: "Bàn làm việc Kiểm duyệt Nhân sự",
    desc: "Thiết kế cho nhân viên đọc nhanh, lọc theo kênh/chủ đề/cảm xúc và phê duyệt, chỉnh sửa hoặc từ chối nhãn AI kèm lý do bắt buộc.",
    icon: <CheckSquare className="h-5 w-5 text-amber-400" />,
    bullets: ["Ghi nhận lịch sử người duyệt & lý do", "Đồng bộ tức thì với báo cáo và Trợ lý AI"],
  },
  {
    code: "TRỢ LÝ AI · NỘI BỘ",
    title: "Trợ lý Hỏi đáp Tiếng Việt & Biểu đồ",
    desc: "Tìm kiếm kết hợp ngữ nghĩa và từ khóa trên dữ liệu đã nhập, trả lời kèm minh chứng và tự động hỏi lại làm rõ khi câu hỏi mơ hồ.",
    icon: <MessageSquareText className="h-5 w-5 text-emerald-400" />,
    bullets: ["Cập nhật ngay khi Nhập, Sửa hoặc Xóa", "Tạo biểu đồ trực quan ngay trong hội thoại"],
  },
  {
    code: "PHÂN QUYỀN 3 VAI TRÒ",
    title: "Kiểm soát Quyền truy cập 3 vai trò",
    desc: "Phân tách 3 vai trò Quản trị viên, Người kiểm duyệt và Chuyên viên phân tích; xác thực token phía máy chủ và chặn thao tác vượt quyền.",
    icon: <ShieldCheck className="h-5 w-5 text-zinc-200" />,
    bullets: ["Chuyên viên phân tích bị giới hạn kênh nội bộ nhạy cảm", "Không tin tưởng quyền do trình duyệt tự khai báo"],
  },
];

export function FeaturesPage({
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
        active="features"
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
            Tính năng · Nghiệp vụ Voice of Customer
          </div>
          <h1 className="mt-3 max-w-3xl text-balance font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
            Công cụ phân tích &amp; kiểm duyệt dành riêng cho nhân viên doanh nghiệp
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Mỗi tính năng được thiết kế xoay quanh thao tác thực tế của đội ngũ CSKH, Kỹ thuật và Quản lý chất lượng —
            đọc nhanh, lọc chuẩn, đối chiếu minh chứng và ra quyết định nội bộ.
          </p>
        </div>

        <section className="grid grid-cols-1 gap-5 py-12 md:grid-cols-2 lg:grid-cols-3">
          {FEATURE_BLOCKS.map((f) => (
            <article
              key={f.code}
              className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#070B09] p-6 transition hover:border-emerald-400/50"
            >
              <div>
                <div className="flex items-center justify-between font-mono text-xs text-zinc-400">
                  <span>{f.code}</span>
                  {f.icon}
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-white">{f.title}</h2>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300 sm:text-sm">{f.desc}</p>
              </div>

              <ul className="mt-5 space-y-1.5 border-t border-white/10 pt-4 font-mono text-xs text-zinc-400">
                {f.bullets.map((b) => (
                  <li key={b}>· {b}</li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-400/30 bg-[#070B09] p-6 sm:p-8">
          <div>
            <div className="font-display text-xl font-bold text-white">
              Sẵn sàng kiểm thử trực tiếp trên dữ liệu mẫu?
            </div>
            <p className="mt-1 text-xs text-zinc-300 sm:text-sm">
              Đăng nhập theo vai trò nhân sự để trải nghiệm đầy đủ Tra cứu phản hồi, Kiểm duyệt và Trợ lý AI.
            </p>
          </div>
          <button
            type="button"
            onClick={onEnterWorkspace}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            Vào hệ thống <ArrowRight className="h-4 w-4" />
          </button>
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
