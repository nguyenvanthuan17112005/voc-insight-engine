import { BarChart3, CheckCircle2, ClipboardCheck, FileText, Lock, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { PublicPageFrame, SectionPill } from "@/components/landing/GridShell";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const MODULES = [
  {
    icon: BarChart3,
    title: "Tổng quan & Đo lường",
    desc: "Theo dõi số phản hồi hợp lệ, số vụ việc và khách hàng định danh trên các biểu đồ phân tách rõ theo chủ đề và cảm xúc.",
    bullets: ["6 chủ đề vận hành cố định", "Tính theo kỳ & phân bổ cảm xúc"],
  },
  {
    icon: ClipboardCheck,
    title: "Kiểm duyệt AI (Human-in-the-Loop)",
    desc: "Mỗi gợi ý phân loại của AI đều kèm bằng chứng từ câu gốc. Kiểm duyệt viên có thể chấp nhận, chỉnh sửa nhãn hoặc từ chối kèm lý do.",
    bullets: ["Lưu lịch sử sửa nhãn & nhật ký", "Đặt cờ ưu tiên cho sự cố thiết bị"],
  },
  {
    icon: Sparkles,
    title: "Trợ lý phân tích AI có kiểm chứng",
    desc: "Hỏi đáp bằng tiếng Việt tự nhiên ngay trên dữ liệu phản hồi. Mọi con số trả về đều qua kiểm tra khớp với cơ sở dữ liệu.",
    bullets: ["Gắn kèm mã trích dẫn bản ghi gốc", "Hoạt động cục bộ, không gọi API ngoài"],
  },
  {
    icon: Upload,
    title: "Tiếp nhận CSV & Khu cách ly lỗi",
    desc: "Kiểm tra cấu trúc, mã bản ghi và ngày phát sinh khi nhập tệp mới. Bản ghi thiếu trường được cách ly để xử lý riêng.",
    bullets: ["Phát hiện trùng lặp & thiếu trường", "Không làm sai lệch thống kê tổng"],
  },
  {
    icon: FileText,
    title: "Báo cáo điều hành & Sổ hành động",
    desc: "Tổng hợp báo cáo định kỳ phân tách sự kiện quan sát, phản ánh khách hàng và giả thuyết nội bộ; quản lý đầu việc khắc phục.",
    bullets: ["Quy trình duyệt báo cáo rõ ràng", "Tự đánh dấu báo cáo cũ khi dữ liệu đổi"],
  },
  {
    icon: Lock,
    title: "Phân quyền & Che thông tin cá nhân",
    desc: "Tự động che số điện thoại, email trước khi đưa vào phân tích. Phân quyền theo 3 vai trò ngay tại máy chủ.",
    bullets: ["Ẩn số liệu nhóm dưới 5 khách hàng", "Quản trị viên, Kiểm duyệt viên, Phân tích viên"],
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
    <div className="min-h-screen overflow-x-clip bg-white text-[#1C1D1F]">
      <PublicHeader
        active="features"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        <section className="bg-white">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-20">
            <SectionPill>Tính năng · Phân tích phản hồi khách hàng</SectionPill>
            <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-[-0.02em] sm:text-5xl sm:leading-[1.1]">
              <span className="text-[#1C1D1F]">Công cụ phân tích &amp; kiểm duyệt </span>
              <span className="text-[#6E717A]">dành cho nhân viên doanh nghiệp</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5A5D65] sm:text-lg">
              Mỗi tính năng được thiết kế xoay quanh thao tác thực tế của đội ngũ CSKH, Kỹ thuật và Quản lý chất lượng — đọc nhanh, lọc chuẩn, đối chiếu minh chứng và ra quyết định nội bộ.
            </p>
          </PublicPageFrame>
        </section>

        <section className="border-t border-[#E8E8EA] bg-[#FAFAFA]">
          <PublicPageFrame className="px-5 py-14 sm:px-8 sm:py-20">
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#E8E8EA] bg-[#E8E8EA] md:grid-cols-2 lg:grid-cols-3">
              {MODULES.map((m) => {
                const Icon = m.icon;
                return (
                  <article key={m.title} className="flex flex-col justify-between bg-white p-6">
                    <div>
                      <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] text-[#3B5BDB]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h2 className="mt-4 text-lg font-semibold text-[#1C1D1F]">{m.title}</h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#5A5D65]">{m.desc}</p>
                    </div>
                    <ul className="mt-5 space-y-1.5 border-t border-[#E8E8EA] pt-4 text-[13px] text-[#5A5D65]">
                      {m.bullets.map((b) => (
                        <li key={b} className="flex items-center gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2B8A3E]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#E8E8EA] bg-white p-6 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#3B5BDB]" />
                <span className="text-sm font-medium text-[#1C1D1F]">
                  Phân quyền 3 vai trò: Quản trị viên · Kiểm duyệt viên · Phân tích viên
                </span>
              </div>
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="cursor-pointer rounded-lg bg-[#1C1D1F] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#323438]"
              >
                Vào hệ thống →
              </button>
            </div>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="features"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
