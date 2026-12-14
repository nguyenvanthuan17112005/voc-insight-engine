import { CheckCircle2 } from "lucide-react";
import { PublicPageFrame, SectionPill } from "@/components/landing/GridShell";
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
    <div className="min-h-screen overflow-x-clip bg-white text-[#1C1D1F]">
      <PublicHeader
        active="about"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        <section className="bg-white">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-20">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <SectionPill>Giới thiệu · Song Nhật Việt Nam</SectionPill>
                <h1 className="mt-4 text-3xl font-semibold tracking-[-0.02em] sm:text-5xl sm:leading-[1.1]">
                  <span className="text-[#1C1D1F]">Trí tuệ Khách hàng minh bạch </span>
                  <span className="text-[#6E717A]">cho doanh nghiệp B2B Việt Nam</span>
                </h1>
              </div>

              <div className="space-y-4 text-base leading-relaxed text-[#5A5D65] lg:col-span-6">
                <p>
                  SongNhat VoC Insight Engine (AI-12) được xây dựng để giải quyết bài toán thực tế của doanh nghiệp B2B: phản hồi khách hàng nằm rải rác ở nhiều kênh văn bản (ticket bảo hành, email trao đổi, khảo sát sau dịch vụ, ghi chú hiện trường) và cần được tổng hợp trung thực.
                </p>
                <p>
                  Thay vì để AI tự tạo báo cáo thiếu căn cứ, SongNhat đặt con người ở trung tâm (Human-in-the-Loop), giữ nguyên dữ liệu gốc và đảm bảo mọi chỉ số đều kiểm chứng được.
                </p>
              </div>
            </div>
          </PublicPageFrame>
        </section>

        <section className="border-t border-[#E8E8EA] bg-[#FAFAFA]">
          <PublicPageFrame className="px-5 py-14 sm:px-8 sm:py-20">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#1C1D1F]">
              Nguyên tắc tuân thủ &amp; giới hạn phạm vi
            </h2>

            <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#E8E8EA] bg-[#E8E8EA] md:grid-cols-2">
              {BOUNDARIES.map(([code, text]) => (
                <div key={code} className="flex items-start gap-3 bg-white p-6">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2B8A3E]" />
                  <div>
                    <div className="text-[13px] font-semibold text-[#3B5BDB]">{code}</div>
                    <p className="mt-1.5 text-base leading-relaxed text-[#5A5D65]">{text}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E8E8EA] bg-white p-6 sm:p-8">
              <div>
                <h2 className="text-xl font-semibold text-[#1C1D1F]">
                  Bắt đầu làm việc trên Hệ thống Song Nhật
                </h2>
                <p className="mt-1 text-base text-[#5A5D65]">
                  Đăng nhập để xem Tổng quan, kiểm duyệt hàng đợi nhân sự hoặc thử nghiệm Trợ lý AI.
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="cursor-pointer rounded-lg border border-[#E8E8EA] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1D1F] transition hover:bg-[#FAFAFA]"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="cursor-pointer rounded-lg bg-[#1C1D1F] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#323438]"
                >
                  Vào hệ thống →
                </button>
              </div>
            </div>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="about"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
