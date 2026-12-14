import { CheckCircle2, Database, FileSearch, History, Lock } from "lucide-react";
import { RevealSection } from "./GridShell";

const STANDARDS = [
  {
    icon: FileSearch,
    title: "Truy vết nguyên văn",
    desc: "Bấm vào con số tổng hợp để mở ngay câu phản hồi gốc đã che thông tin cá nhân.",
  },
  {
    icon: Database,
    title: "Đếm số liệu chính xác",
    desc: "Mọi con số đều đếm trực tiếp từ cơ sở dữ liệu, không do AI tự ước lượng.",
  },
  {
    icon: Lock,
    title: "Bảo mật nội bộ",
    desc: "Vận hành tại chỗ và tự động ẩn thông tin liên hệ cá nhân trước khi phân tích.",
  },
  {
    icon: CheckCircle2,
    title: "Kiểm duyệt con người",
    desc: "Nhân viên kiểm duyệt phê duyệt, sửa nhãn hoặc từ chối gợi ý AI trước khi chốt.",
  },
  {
    icon: History,
    title: "Nhật ký kiểm toán",
    desc: "Ghi nhận vai trò, thời điểm và lý do cho từng lần duyệt hoặc thay đổi nhãn.",
  },
];

export function DarkPrinciplesBand() {
  return (
    <section className="relative overflow-hidden bg-[#0F0F10] py-20 text-white sm:py-24">
      {/* Delicate custom SVG gradient arc at the top */}
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 w-full"
      >
        <defs>
          <linearGradient id="sn-top-arc" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3B5BDB" stopOpacity="0.15" />
            <stop offset="35%" stopColor="#3B5BDB" stopOpacity="0.65" />
            <stop offset="68%" stopColor="#8B5CF6" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#F08C00" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <path
          d="M0,96 Q600,8 1200,96"
          fill="none"
          stroke="url(#sn-top-arc)"
          strokeWidth="1.5"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-[1200px] px-5 sm:px-8">
        <RevealSection>
          <div className="max-w-2xl">
            <span className="inline-flex rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[13px] font-medium text-[#E4E4E7]">
              Chuẩn mực doanh nghiệp
            </span>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.02em] text-white sm:text-[40px] sm:leading-[1.12]">
              Minh bạch dữ liệu. Kiểm soát bởi con người.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {STANDARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-5"
                >
                  <div className="mb-4 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] text-[#A5B4FC]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#C4C4CC]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </RevealSection>
      </div>
    </section>
  );
}
