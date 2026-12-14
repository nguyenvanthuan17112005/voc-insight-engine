import { CheckCircle2, Cpu, Database, Lock, ShieldCheck } from "lucide-react";
import { PublicPageFrame, SectionPill } from "@/components/landing/GridShell";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const STACK_ITEMS = [
  {
    icon: Cpu,
    title: "Máy chủ Python chuẩn (stdlib)",
    sub: "Cổng API & xác thực nội bộ",
    desc: "Phục vụ giao diện web, truy vấn cơ sở dữ liệu trực tiếp và kiểm soát phân quyền 3 vai trò phía máy chủ.",
  },
  {
    icon: Database,
    title: "Kho dữ liệu SQLite xác định",
    sub: "Nguồn sự thật duy nhất",
    desc: "Lưu trữ bản ghi gốc, nhãn đã kiểm duyệt, nhật ký thao tác và tính toán thống kê không qua ước lượng AI.",
  },
  {
    icon: Lock,
    title: "AI cục bộ (Ollama) & lớp kiểm tra",
    sub: "Không gọi API bên ngoài",
    desc: "Mô hình ngôn ngữ chạy cục bộ trên máy chủ nội bộ; mọi câu trả lời đều qua bước đối chiếu mã nguồn và số liệu.",
  },
  {
    icon: ShieldCheck,
    title: "Kiểm toán & bảo mật nhiều lớp",
    sub: "Lưu vết đầy đủ",
    desc: "Tự động che thông tin cá nhân, phát hiện prompt injection và ghi nhận mọi thay đổi nhãn theo vai trò.",
  },
];

const VERIFICATION_POINTS = [
  "Không gửi dữ liệu khách hàng ra dịch vụ đám mây bên ngoài.",
  "Không tự động huấn luyện lại mô hình từ thao tác sửa nhãn.",
  "Giữ nguyên văn bản gốc để kiểm duyệt viên mở đối chiếu bất cứ lúc nào.",
  "Ẩn số liệu các nhóm dưới 5 khách hàng đối với vai trò phân tích.",
];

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
    <div className="min-h-screen overflow-x-clip bg-white text-[#1C1D1F]">
      <PublicHeader
        active="technology"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        <section className="bg-white">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-20">
            <SectionPill>Công nghệ · Kiến trúc nội bộ</SectionPill>
            <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-[-0.02em] sm:text-5xl sm:leading-[1.1]">
              <span className="text-[#1C1D1F]">Hạ tầng tách lớp ổn định, </span>
              <span className="text-[#6E717A]">không khóa chặt vào API trả phí</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5A5D65] sm:text-lg">
              Hệ thống kết hợp máy chủ HTTP Python chuẩn (stdlib), lõi dữ liệu xác định SQLite và lớp phân loại tiếng Việt có kiểm soát giúp vận hành gọn nhẹ, minh bạch và dễ kiểm toán.
            </p>
          </PublicPageFrame>
        </section>

        <section className="border-t border-[#E8E8EA] bg-[#FAFAFA]">
          <PublicPageFrame className="px-5 py-14 sm:px-8 sm:py-20">
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#E8E8EA] bg-[#E8E8EA] md:grid-cols-2">
              {STACK_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className="bg-white p-6 sm:p-8">
                    <div className="flex items-center gap-3">
                      <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] text-[#3B5BDB]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold text-[#1C1D1F]">{item.title}</h2>
                        <div className="text-[13px] text-[#5A5D65]">{item.sub}</div>
                      </div>
                    </div>
                    <p className="mt-4 text-base leading-relaxed text-[#5A5D65]">
                      {item.desc}
                    </p>
                  </article>
                );
              })}
            </div>

            <div className="mt-10 rounded-xl border border-[#E8E8EA] bg-white p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-[#1C1D1F]">
                Chu trình kiểm định &amp; lưu vết
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {VERIFICATION_POINTS.map((point) => (
                  <div key={point} className="flex items-start gap-2.5 text-sm text-[#5A5D65]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2B8A3E]" />
                    <span>{point}</span>
                  </div>
                ))}
              </div>
            </div>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="technology"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
